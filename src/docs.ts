import { OpenApiGeneratorV3 } from '@asteasolutions/zod-to-openapi';
import { registry } from './contract';

export function getOpenApiDocumentation() {
  const generator = new OpenApiGeneratorV3(registry.definitions);

  return generator.generateDocument({
    openapi: '3.0.0',
    info: {
      version: '1.0.0',
      title: 'Perfect Pitch API',
      description: 'API for managing music pitches',
    },
    servers: [{ url: 'http://localhost:3000' }],
  });
}