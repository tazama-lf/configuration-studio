import * as dotenv from 'dotenv';

dotenv.config({ path: '.env' });

import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import fastifyHelmet from '@fastify/helmet';
import { AppModule } from './app.module';
import { ConfigService } from '@nestjs/config';
import { Logger, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { isProductionEnv, parseCorsOrigins, parseTrustProxy } from './config/runtime-config';
import { registerEmptyBodyJsonParser, MAX_PARAM_LENGTH } from './config/fastify-config';

/**
 * Create and configure the Nest application (adapter + plugins + global pipes +
 * CORS + Swagger). Exported so tests can exercise the real Fastify wiring with
 * `app.inject()`; `bootstrap()` below just adds listen().
 */
export async function createApp(): Promise<NestFastifyApplication> {
  // Fastify reads `trust proxy` once at construction (unlike Express, where it
  // is set at runtime), so resolve TRUST_PROXY before creating the adapter.
  // TRUSTED_PROXY lists the proxy addresses (IPs/CIDR/named ranges) that the
  // hop count applies to, so a direct client cannot spoof X-Forwarded-For.
  const trustedProxies = (process.env.TRUSTED_PROXY ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  const trustProxy = parseTrustProxy(process.env.TRUST_PROXY, trustedProxies);
  const adapter = new FastifyAdapter({ trustProxy, routerOptions: { maxParamLength: MAX_PARAM_LENGTH } });
  // bodyParser:false — Nest would otherwise (re)register its own JSON parser
  // during init() and collide with the lenient one we install below
  // (FST_ERR_CTP_ALREADY_PRESENT). This API is JSON-only, so we register just
  // the JSON parser ourselves.
  const app = await NestFactory.create<NestFastifyApplication>(AppModule, adapter, { bodyParser: false });
  const configService = app.get(ConfigService);

  // NODE_ENV drives environment-specific behavior below (Swagger, CSP);
  // 'production' and 'prod' both count as production.
  const isProduction = isProductionEnv(configService.get<string>('NODE_ENV'));

  // Allowed CORS origins. `origin: true` used to reflect any Origin header
  // back together with credentials; restrict to the origins configured via
  // CORS_ORIGINS (comma-separated), default to the dev frontend when unset,
  // and allow none when explicitly set empty. See parseCorsOrigins.
  const corsOrigins = parseCorsOrigins(configService.get<string>('CORS_ORIGINS'));

  // Accept a body-less request that still declares Content-Type: application/json
  // (e.g. DELETE) instead of Fastify's default 400. See registerEmptyBodyJsonParser.
  registerEmptyBodyJsonParser(app.getHttpAdapter().getInstance());

  /**
   * Security headers. Full helmet (incl. its default CSP) in production; in
   * development the CSP is relaxed so the Swagger UI (which loads its assets
   * from a CDN) still renders, and Swagger is only mounted outside production
   * anyway. On Fastify, helmet is registered as an instance plugin.
   */
  await app.register(
    fastifyHelmet,
    isProduction
      ? {}
      : {
          contentSecurityPolicy: {
            directives: {
              defaultSrc: [`'self'`, 'cdn.jsdelivr.net'],
              scriptSrc: [`'self'`, `'unsafe-inline'`, 'cdn.jsdelivr.net'],
              styleSrc: [`'self'`, `'unsafe-inline'`, 'cdn.jsdelivr.net'],
              imgSrc: [`'self'`, 'data:'],
              // Helmet defaults this on; Safari honours it even for
              // http://localhost and then refuses to load Swagger's assets, so
              // drop it outside production where Swagger is served over http.
              upgradeInsecureRequests: null,
            },
          },
        },
  );

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  app.enableCors({
    origin: corsOrigins,
    credentials: true,
    // @fastify/cors defaults to GET,HEAD,POST — a browser would reject the
    // PUT/DELETE preflights the config CRUD needs. List the methods explicitly
    // (the adapter passes these straight through without adding any).
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  });

  /**
   * Swagger exposes the full API surface (paths, DTOs, auth scheme) to
   * anyone without authentication. Serving it in production hands an
   * attacker a complete map of the API. Only mount it outside production.
   */
  if (!isProduction) {
    const config = new DocumentBuilder()
      .setTitle('Tazama Config Studio API')
      .setDescription('Tazama Config Studio APIs')
      .setVersion('1.0')
      .addBearerAuth({ type: 'http', scheme: 'bearer' }, 'jwt')
      .build();

    const doc = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('api/docs', app, doc);
  } else {
    new Logger('Bootstrap').log('Swagger UI disabled in production (set NODE_ENV != production to enable)');
  }

  return app;
}

async function bootstrap(): Promise<void> {
  const app = await createApp();
  const configService = app.get(ConfigService);
  const logger = new Logger('Bootstrap');
  const port = configService.get<number>('PORT') ?? 3015;
  // Bind all interfaces so the service is reachable behind a container/proxy.
  await app.listen(port, '0.0.0.0');
  logger.log(`Application is running on: http://localhost:${port}`);
}

// Only start the server when run directly (not when imported by a test).
if (require.main === module) {
  void bootstrap();
}
