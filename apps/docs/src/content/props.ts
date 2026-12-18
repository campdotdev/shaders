import { cache } from 'react';

import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { format } from 'prettier';
import ts from 'typescript';

import { PROP_DESCRIPTIONS } from './prop-descriptions';

export interface PropRow {
  name: string;
  type: string;
  description: string;
  defaultValue?: string;
  defaultSummary?: string;
}

const SUMMARY_MAX_LENGTH = 24;

const DEFAULT_PRINT_WIDTH = 80;

export const getComponentProps = cache(async (slug: string): Promise<PropRow[]> => {
  const wrapperPath = resolve(
    process.cwd(),
    '..',
    '..',
    'packages',
    'shaders',
    'src',
    'components',
    slug,
    `${slug}.tsx`,
  );
  const componentName = slug
    .split('-')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join('');

  return extractProps(
    await readFile(wrapperPath, 'utf8'),
    componentName,
    PROP_DESCRIPTIONS[slug] ?? {},
  );
});

export const getComponentDefaults = cache(
  async (slug: string): Promise<Record<string, unknown>> =>
    Object.fromEntries(
      (await getComponentProps(slug)).flatMap((row) =>
        row.defaultValue === undefined ? [] : [[row.name, parseLiteral(row.defaultValue)]],
      ),
    ),
);

export async function extractProps(
  source: string,
  componentName: string,
  descriptions: Record<string, string>,
): Promise<PropRow[]> {
  const file = ts.createSourceFile('component.tsx', source, ts.ScriptTarget.Latest, true);

  const propsInterface = file.statements.find(
    (statement): statement is ts.InterfaceDeclaration =>
      ts.isInterfaceDeclaration(statement) && statement.name.text === `${componentName}Props`,
  );

  if (!propsInterface) {
    throw new Error(`No ${componentName}Props interface found`);
  }

  const defaults = readDestructuringDefaults(file, componentName);

  return Promise.all(
    propsInterface.members.filter(ts.isPropertySignature).map(async (member): Promise<PropRow> => {
      const name = member.name.getText(file);
      const description = descriptions[name]?.trim();

      if (description === undefined || description === '') {
        throw new Error(`Prop "${name}" on ${componentName}Props has no description`);
      }

      const initializer = defaults.get(name);
      const defaultValue = initializer ? await formatDefault(file, initializer) : undefined;

      return {
        name,
        type: member.type ? member.type.getText(file) : 'unknown',
        description,
        defaultValue,
        defaultSummary: summarizeDefault(defaultValue),
      };
    }),
  );
}

function readDestructuringDefaults(
  file: ts.SourceFile,
  componentName: string,
): Map<string, ts.Expression> {
  const defaults = new Map<string, ts.Expression>();

  const wrapper = file.statements.find(
    (statement): statement is ts.FunctionDeclaration =>
      ts.isFunctionDeclaration(statement) && statement.name?.text === componentName,
  );
  const propsParam = wrapper?.parameters[0];

  if (!propsParam || !ts.isObjectBindingPattern(propsParam.name)) return defaults;

  for (const element of propsParam.name.elements) {
    if (element.initializer) {
      defaults.set((element.propertyName ?? element.name).getText(file), element.initializer);
    }
  }

  return defaults;
}

async function formatDefault(file: ts.SourceFile, initializer: ts.Expression): Promise<string> {
  const literal = ts.isIdentifier(initializer)
    ? (findConstantInitializer(file, initializer.text) ?? initializer)
    : initializer;
  const printer = ts.createPrinter({ removeComments: true });
  const expression = printer.printNode(ts.EmitHint.Expression, literal, file);

  const statement = await format(`const value = ${expression};`, {
    parser: 'typescript',
    singleQuote: true,
    trailingComma: 'all',
    printWidth: DEFAULT_PRINT_WIDTH,
  });

  return statement.replace(/^const value = /, '').replace(/;\n$/, '');
}

function findConstantInitializer(file: ts.SourceFile, name: string): ts.Expression | undefined {
  for (const statement of file.statements) {
    if (!ts.isVariableStatement(statement)) continue;

    for (const declaration of statement.declarationList.declarations) {
      if (ts.isIdentifier(declaration.name) && declaration.name.text === name) {
        return declaration.initializer;
      }
    }
  }

  return undefined;
}

function summarizeDefault(defaultValue: string | undefined): string | undefined {
  if (defaultValue === undefined) return undefined;
  if (defaultValue.includes('\n') || defaultValue.length > SUMMARY_MAX_LENGTH) return undefined;

  return defaultValue;
}

export function parseLiteral(source: string): unknown {
  const file = ts.createSourceFile('default.ts', `(${source});`, ts.ScriptTarget.Latest, true);
  const [statement] = file.statements;

  if (statement === undefined || !ts.isExpressionStatement(statement)) {
    throw new Error(`Default is not an expression: ${source}`);
  }

  return literalValue(statement.expression);
}

function literalValue(node: ts.Expression): unknown {
  if (ts.isParenthesizedExpression(node)) return literalValue(node.expression);
  if (ts.isNumericLiteral(node)) return Number(node.text);
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  if (node.kind === ts.SyntaxKind.TrueKeyword) return true;
  if (node.kind === ts.SyntaxKind.FalseKeyword) return false;

  if (
    ts.isPrefixUnaryExpression(node) &&
    node.operator === ts.SyntaxKind.MinusToken &&
    ts.isNumericLiteral(node.operand)
  ) {
    return -Number(node.operand.text);
  }

  if (ts.isArrayLiteralExpression(node)) return node.elements.map(literalValue);

  if (ts.isObjectLiteralExpression(node)) {
    return Object.fromEntries(
      node.properties.map((property) => {
        if (
          !ts.isPropertyAssignment(property) ||
          !(ts.isIdentifier(property.name) || ts.isStringLiteral(property.name))
        ) {
          throw new Error(`Default has a property that isn't a literal: ${property.getText()}`);
        }

        return [property.name.text, literalValue(property.initializer)];
      }),
    );
  }

  throw new Error(`Default is not a literal: ${node.getText()}`);
}
