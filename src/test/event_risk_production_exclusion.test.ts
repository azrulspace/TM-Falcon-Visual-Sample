import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  isEventRiskPreviewAllowed,
  isEventRiskPreviewActive,
} from '../preview/eventRisk/eventRiskPreviewConfig.ts';

test('Event Risk Preview: Production Bundle Exclusion Guard', async (t) => {
  await t.test('isEventRiskPreviewAllowed & isEventRiskPreviewActive return false in production', () => {
    const prevNodeEnv = process.env.NODE_ENV;
    const prevFlag = process.env.VITE_ENABLE_EVENT_RISK_PREVIEW;
    try {
      process.env.NODE_ENV = 'production';
      delete process.env.VITE_ENABLE_EVENT_RISK_PREVIEW;

      assert.strictEqual(
        isEventRiskPreviewAllowed(),
        false,
        'Preview must be strictly disabled when NODE_ENV=production'
      );
      assert.strictEqual(
        isEventRiskPreviewActive({ urlSearch: '?preview=1', appPreviewFlag: true }),
        false,
        'URL ?preview=1 and appPreviewFlag must NOT activate preview in production builds'
      );
    } finally {
      if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = prevNodeEnv;
      if (prevFlag === undefined) delete process.env.VITE_ENABLE_EVENT_RISK_PREVIEW;
      else process.env.VITE_ENABLE_EVENT_RISK_PREVIEW = prevFlag;
    }
  });

  await t.test('eventRiskPreviewConfig explicitly checks import.meta.env.PROD and EventDetail guards PreviewLabSheet', () => {
    const configSource = fs.readFileSync(
      path.resolve('src/preview/eventRisk/eventRiskPreviewConfig.ts'),
      'utf8'
    );
    assert.ok(
      configSource.includes('PROD === true'),
      'eventRiskPreviewConfig.ts must explicitly check import.meta.env.PROD'
    );

    const pageSource = fs.readFileSync(path.resolve('src/pages/EventDetail.tsx'), 'utf8');
    assert.ok(
      pageSource.includes('isEventRiskPreviewAllowed'),
      'EventDetail.tsx must guard EventRiskPreviewLabSheet with isEventRiskPreviewAllowed()'
    );
  });

  await t.test('production build bundle does not leak Preview Lab scenario labels when built without flag', () => {
    const distDir = path.resolve('dist', 'assets');
    if (fs.existsSync(distDir) && process.env.VITE_ENABLE_EVENT_RISK_PREVIEW !== 'true') {
      const jsFiles = fs.readdirSync(distDir).filter((f) => f.endsWith('.js'));
      const mainBundles = jsFiles.filter((f) => f.startsWith('index-'));
      for (const file of mainBundles) {
        const content = fs.readFileSync(path.join(distDir, file), 'utf8');
        assert.ok(
          !content.includes('event-risk-preview-lab-sheet'),
          `Production bundle ${file} must not include EventRiskPreviewLabSheet`
        );
      }
    }
  });
});
