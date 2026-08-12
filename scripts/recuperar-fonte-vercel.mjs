#!/usr/bin/env node
// Recupera o codigo-fonte de um deployment do Vercel para uma pasta local.
//
// Uso:
//   export VERCEL_TOKEN=seu_token
//   node scripts/recuperar-fonte-vercel.mjs 9cejkZTKB
//
// O ID do deployment aparece na trilha do painel: Deployments / <ID> / Source
//
// Variaveis opcionais:
//   VERCEL_TEAM  slug do time (padrao: luciano-sandoval-8620s-projects)
//   OUT_DIR      pasta de destino (padrao: nutri-agent-recuperado)

import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

const TOKEN = process.env.VERCEL_TOKEN;
const DEPLOYMENT = process.argv[2] || process.env.DEPLOYMENT_ID;
const TEAM = process.env.VERCEL_TEAM ?? 'luciano-sandoval-8620s-projects';
const OUT = process.env.OUT_DIR ?? 'nutri-agent-recuperado';

if (!TOKEN || !DEPLOYMENT) {
  console.error('Faltou VERCEL_TOKEN ou o ID do deployment.');
  console.error('Uso: VERCEL_TOKEN=xxx node scripts/recuperar-fonte-vercel.mjs <deployment-id>');
  process.exit(1);
}

// Arquivos que nao podem ir para um repositorio publico.
const SENSIVEIS = /(^|\/)(\.env(\.|$)|.*SEGREDOS.*|\.pgdata(\/|$))/i;
const sensiveisBaixados = [];

async function api(caminho) {
  const url = new URL(`https://api.vercel.com${caminho}`);
  if (TEAM) url.searchParams.set('slug', TEAM);
  const res = await fetch(url, { headers: { Authorization: `Bearer ${TOKEN}` } });
  if (!res.ok) {
    throw new Error(`${res.status} ${res.statusText} em ${caminho}\n${await res.text()}`);
  }
  return res;
}

async function baixarArquivo(uid, caminho) {
  const res = await api(`/v7/deployments/${DEPLOYMENT}/files/${uid}`);
  const corpo = await res.text();

  // A API ora devolve o arquivo cru, ora um JSON { data: <base64> }.
  let conteudo;
  if ((res.headers.get('content-type') ?? '').includes('application/json')) {
    try {
      conteudo = Buffer.from(JSON.parse(corpo).data ?? '', 'base64');
    } catch {
      conteudo = Buffer.from(corpo);
    }
  } else {
    conteudo = Buffer.from(corpo);
  }

  const destino = join(OUT, caminho);
  await mkdir(dirname(destino), { recursive: true });
  await writeFile(destino, conteudo);

  if (SENSIVEIS.test(caminho)) sensiveisBaixados.push(caminho);
  console.log('OK ', caminho);
}

async function percorrer(nos, prefixo = '') {
  for (const no of nos) {
    const caminho = prefixo ? `${prefixo}/${no.name}` : no.name;
    if (no.type === 'directory') {
      await percorrer(no.children ?? [], caminho);
    } else if (no.uid) {
      await baixarArquivo(no.uid, caminho);
    }
  }
}

const arvore = await (await api(`/v6/deployments/${DEPLOYMENT}/files`)).json();
await percorrer(Array.isArray(arvore) ? arvore : (arvore.files ?? []));

console.log(`\nPronto. Arquivos em ./${OUT}`);

if (sensiveisBaixados.length) {
  console.log('\nATENCAO - arquivos sensiveis baixados. NAO comite estes:');
  for (const arquivo of sensiveisBaixados) console.log('  !', arquivo);
  console.log('\nRotacione as credenciais que estiverem neles.');
}
