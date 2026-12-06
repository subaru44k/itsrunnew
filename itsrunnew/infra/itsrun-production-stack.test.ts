import { App } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { describe, expect, it } from 'vitest';
import { runInNewContext } from 'node:vm';
import { ItsRunPreviewStack } from './itsrun-preview-stack';
import { ItsRunProductionStack } from './itsrun-production-stack';
import pageMetadata from '../src/data/page-metadata.json';

const environment = { account: '470447451992', region: 'ap-northeast-1' };

describe('ItsRunProductionStack', () => {
  it('creates retained, versioned private hosting with real route and 404 handling', () => {
    const app = new App();
    const template = Template.fromStack(new ItsRunProductionStack(app, 'TestProduction', { env: environment }));
    template.hasResource('AWS::S3::Bucket', {
      DeletionPolicy: 'Retain',
      UpdateReplacePolicy: 'Retain',
      Properties: Match.objectLike({
        VersioningConfiguration: { Status: 'Enabled' },
        PublicAccessBlockConfiguration: {
          BlockPublicAcls: true,
          BlockPublicPolicy: true,
          IgnorePublicAcls: true,
          RestrictPublicBuckets: true,
        },
      }),
    });
    const distributions = template.findResources('AWS::CloudFront::Distribution');
    const serialized = JSON.stringify(distributions);
    expect(serialized).toContain('404.html');
    expect(serialized).toContain('HttpVersion":"http2and3');
    expect(serialized).not.toContain('itsrun.info');
    const functions = JSON.stringify(template.findResources('AWS::CloudFront::Function'));
    expect(functions).toContain("'/tracks': '/'");
    expect(functions).toContain("request.uri = '/index.html'");
    expect(functions).toContain("'/en/oda-field'");
    expect(functions).toContain("request.uri.replace");
    expect(functions).toContain("(tracks|courses)\\\\/[a-z0-9-]+");
    expect(functions).toContain("x-robots-tag");
  }, 20_000);

  it('rewrites course detail URLs in both languages without changing query parameters', () => {
    const template = Template.fromStack(new ItsRunProductionStack(new App(), 'CourseRoutes', { env: environment }));
    const code = Object.values(template.findResources('AWS::CloudFront::Function')).find(resource => resource.Properties.FunctionCode.includes('function redirect('))!.Properties.FunctionCode;
    const handler = runInNewContext(`${code}; handler`);
    for (const prefix of ['', '/en']) for (const suffix of ['', '/']) {
      const request = { uri: `${prefix}/courses/wako-jurin-jogging${suffix}`, querystring: { date: { value: '2026-11-11' } } };
      expect(handler({ request }).uri).toBe(`${prefix}/courses/wako-jurin-jogging/index.html`);
      expect(request.querystring.date.value).toBe('2026-11-11');
    }
  });

  it('attaches the custom domain only when a certificate is supplied with it', () => {
    const app = new App();
    const stack = new ItsRunProductionStack(app, 'TestProductionDomain', {
      env: environment,
      domainName: 'itsrun.info',
      certificateArn: 'arn:aws:acm:us-east-1:470447451992:certificate/00000000-0000-0000-0000-000000000000',
    });
    const template = Template.fromStack(stack);
    template.hasResourceProperties('AWS::CloudFront::Distribution', {
      DistributionConfig: Match.objectLike({ Aliases: ['itsrun.info'] }),
    });
    template.resourceCountIs('AWS::Route53::RecordSet', 0);
  });

  it('permanently redirects both Oda languages and preserves encoded query values', () => {
    const app = new App();
    const template = Template.fromStack(new ItsRunProductionStack(app, 'OdaRedirects', { env: environment }));
    const functions = Object.values(template.findResources('AWS::CloudFront::Function'));
    const code = functions.find(resource => resource.Properties.FunctionCode.includes('function redirect('))!.Properties.FunctionCode;
    const handler = runInNewContext(`${code}; handler`);
    for (const prefix of ['', '/en']) {
      for (const suffix of ['', '/']) {
        const response = handler({ request: {
          uri: `${prefix}/oda-field${suffix}`,
          querystring: {
            date: { value: '2026-09-20' },
            tag: { multiValue: [{ value: 'a%26b' }, { value: '%E6%97%A5%E6%9C%AC%E8%AA%9E' }] },
          },
        } });
        expect(response.statusCode).toBe(301);
        expect(response.headers.location.value).toBe(`${prefix}/tracks/yoyogi-park-athletic-track?date=2026-09-20&tag=a%26b&tag=%E6%97%A5%E6%9C%AC%E8%AA%9E`);
      }
      const destination = handler({ request: { uri: `${prefix}/tracks/yoyogi-park-athletic-track`, querystring: {} } });
      expect(destination.uri).toBe(`${prefix}/tracks/yoyogi-park-athletic-track/index.html`);
      expect(destination.statusCode).toBeUndefined();
    }
  });

  it('redirects all consolidated facility URLs directly to the language-matched detail', () => {
    const template = Template.fromStack(new ItsRunProductionStack(new App(), 'LegacyRedirects', { env: environment }));
    const code = Object.values(template.findResources('AWS::CloudFront::Function')).find(resource => resource.Properties.FunctionCode.includes('function redirect('))!.Properties.FunctionCode;
    const handler = runInNewContext(`${code}; handler`);
    const aliases = { yumenoshima: 'koto-yumenoshima-athletic-stadium', komazawa: 'komazawa-olympic-park-track', komazawa_olympic: 'komazawa-olympic-park-track', todoroki: 'todoroki-athletic-stadium' };
    for (const [path, id] of Object.entries(aliases)) for (const prefix of ['', '/en']) for (const suffix of ['', '/']) {
      const response = handler({ request: { uri: `${prefix}/${path}${suffix}`, querystring: { date: { value: '2026-10-12' }, tag: { multiValue: [{ value: 'a%26b' }, { value: '%E6%97%A5' }] } } } });
      expect(response.statusCode).toBe(301);
      expect(response.headers.location.value).toBe(`${prefix}/tracks/${id}?date=2026-10-12&tag=a%26b&tag=%E6%97%A5`);
      expect(handler({ request: { uri: `${prefix}/tracks/${id}`, querystring: {} } }).uri).toBe(`${prefix}/tracks/${id}/index.html`);
    }
  });

  it('rewrites every fixed route to its own shell while keeping the root at index.html', () => {
    const app = new App();
    const template = Template.fromStack(new ItsRunProductionStack(app, 'FixedRouteShells', { env: environment }));
    const functions = Object.values(template.findResources('AWS::CloudFront::Function'));
    const code = functions.find(resource => resource.Properties.FunctionCode.includes('function redirect('))!.Properties.FunctionCode;
    const handler = runInNewContext(`${code}; handler`);
    const fixedRoutes = Object.values(pageMetadata).flatMap(page => [
      page.path ? `/${page.path}` : '/',
      page.path ? `/en/${page.path}` : '/en/',
    ]);

    for (const route of fixedRoutes) {
      const response = handler({ request: { uri: route, querystring: {} } });
      const shellPath = route === '/' ? '/index.html' : `${route.replace(/\/$/, '')}/index.html`;
      expect(response.uri).toBe(shellPath);
      expect(response.statusCode).toBeUndefined();
    }
  });

  it('keeps the pointer uncached on both environments and bounds generation retention', () => {
    const stacks = [new ItsRunProductionStack(new App(), 'GenerationProduction', { env: environment }), new ItsRunPreviewStack(new App(), 'GenerationPreview', { env: environment })];
    for (const stack of stacks) {
      const template = Template.fromStack(stack);
      const config = Object.values(template.findResources('AWS::CloudFront::Distribution'))[0].Properties.DistributionConfig;
      const behavior = config.CacheBehaviors.find((item: { PathPattern: string }) => item.PathPattern === 'availability/manifest.json');
      expect(behavior.CachePolicyId).toBe('4135ea2d-6df8-44a3-9df3-4b5a84be39ad');
      expect(behavior.TargetOriginId).toEqual(config.DefaultCacheBehavior.TargetOriginId);
      const bucket = Object.values(template.findResources('AWS::S3::Bucket'))[0].Properties;
      expect(bucket.LifecycleConfiguration.Rules).toEqual(expect.arrayContaining([expect.objectContaining({ Prefix: 'availability/generations/', ExpirationInDays: 7 })]));
      template.resourceCountIs('AWS::Route53::RecordSet', 0);
    }
  });

  it('returns an uncached Japan decision from the dedicated edge behavior', () => {
    const template = Template.fromStack(new ItsRunProductionStack(new App(), 'PrivacyRegion', { env: environment }));
    const functions = template.findResources('AWS::CloudFront::Function');
    const functionId = Object.keys(functions).find(id => functions[id].Properties.FunctionCode.includes('x-itsrun-analytics-region'))!;
    const handler = runInNewContext(`${functions[functionId].Properties.FunctionCode}; handler`);
    template.hasResourceProperties('AWS::CloudFront::Distribution', {
      DistributionConfig: Match.objectLike({
        CacheBehaviors: Match.arrayWith([Match.objectLike({
          PathPattern: 'privacy-region',
          CachePolicyId: '4135ea2d-6df8-44a3-9df3-4b5a84be39ad',
          FunctionAssociations: [{
            EventType: 'viewer-request',
            FunctionARN: { 'Fn::GetAtt': [functionId, 'FunctionARN'] },
          }],
        })]),
      }),
    });
    template.hasResourceProperties('AWS::CloudFront::OriginRequestPolicy', {
      OriginRequestPolicyConfig: Match.objectLike({
        HeadersConfig: { HeaderBehavior: 'whitelist', Headers: ['CloudFront-Viewer-Country'] },
      }),
    });
    for (const country of ['JP', 'FR', 'GB', 'CH', 'US', undefined]) {
      const headers = country ? { 'cloudfront-viewer-country': { value: country } } : {};
      const response = handler({ request: { headers, querystring: { country: { value: 'JP' } } } });
      expect(response.statusCode).toBe(204);
      expect(response.headers['cache-control'].value).toBe('no-store');
      expect(response.headers['x-itsrun-analytics-region'].value).toBe(country === 'JP' ? 'JP' : 'consent-required');
    }
  });

  it('rejects incomplete domain configuration', () => {
    const app = new App();
    expect(() => new ItsRunProductionStack(app, 'InvalidProduction', {
      env: environment,
      domainName: 'itsrun.info',
    })).toThrow(/configured together/);
  });
});
