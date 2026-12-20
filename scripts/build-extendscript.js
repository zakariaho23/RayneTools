import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import ts from 'typescript';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

// Order of ExtendScript modules to assemble
const files = [
  'src/main/lib/utils.ts',
  'src/main/lib/layers.ts',
  'src/main/lib/transform.ts',
  'src/main/lib/audio.ts',
  'src/main/lib/fx.ts',
  'src/main/lib/project.ts',
  'src/main/lib/flow.ts',
  'src/main/index.ts',
];

function transpileToES3(sourceCode) {
  // Remove import statements
  let cleaned = sourceCode.replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"];?/gm, '');
  
  // Remove export keywords
  cleaned = cleaned.replace(/^export\s+/gm, '');

  const result = ts.transpileModule(cleaned, {
    compilerOptions: {
      target: ts.ScriptTarget.ES3,
      module: ts.ModuleKind.None,
      removeComments: false,
      downlevelIteration: false,
      noImplicitUseStrict: true,
    },
  });

  return result.outputText;
}

function buildExtendScript() {
  const outputPath = path.resolve(rootDir, 'dist/index.jsx');

  if (!fs.existsSync(path.resolve(rootDir, 'dist'))) {
    fs.mkdirSync(path.resolve(rootDir, 'dist'), { recursive: true });
  }

  let combinedCode = '';

  for (const relFile of files) {
    const fullPath = path.resolve(rootDir, relFile);
    if (!fs.existsSync(fullPath)) {
      throw new Error(`File not found: ${fullPath}`);
    }
    const content = fs.readFileSync(fullPath, 'utf-8');
    combinedCode += `\n/* --- Source: ${relFile} --- */\n`;
    combinedCode += transpileToES3(content);
  }

  // Top-level flat ExtendScript ES3 structure
  const finalScript = [
    '/* ========================================================================= */',
    '/* RayneTools 1.1 - ExtendScript Host Engine (Pure ECMAScript 3)             */',
    '/* Built specifically for Adobe After Effects ExtendScript Runtime           */',
    '/* ========================================================================= */',
    '',
    combinedCode,
    '',
    '// Explicit Global Assignment for AE ExtendScript',
    'if (typeof $ !== "undefined") {',
    '  $.global.rayneToolsDispatch = rayneToolsDispatch;',
    '  $.rayneToolsDispatch = rayneToolsDispatch;',
    '  $.global.rayneToolsPing = function() { return \'{"success":true,"message":"Host Engine Ready"}\'; };',
    '}',
  ].join('\n');

  fs.writeFileSync(outputPath, finalScript, 'utf-8');
  console.log(`✓ Built 100% Flat ES3 ExtendScript engine to ${outputPath} (${finalScript.length} bytes)`);
}

buildExtendScript();
