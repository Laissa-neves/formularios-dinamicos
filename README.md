# formularios-dinamicos

Formulários montados a partir de um schema JSON. A tela desenha os campos, o schema Zod de validação é gerado do mesmo JSON em tempo de execução e o envio devolve o JSON preenchido para o back-end, que valida tudo de novo. Um editor visual monta o schema com pré-visualização ao lado, e uma IA lê a descrição de cada campo para sugerir valores e apontar respostas que não combinam.

Projeto de estudo. Os três formulários de exemplo (cadastro de cliente, pesquisa de satisfação e solicitação de reembolso) usam dados fictícios.

Link: (em breve)

![Pesquisa de satisfação com a revisão da IA](docs/screenshots/pesquisa-revisao-ia.png)

## Stack

Next.js 16 (App Router e route handlers), React 19, TypeScript, Tailwind CSS 4, React Hook Form, Zod, TanStack Query, SDK da Anthropic (`@anthropic-ai/sdk`), Vitest e Testing Library.

Os schemas ficam em `src/schemas` e os tipos saem deles com `z.infer`. Os formulários usam React Hook Form com `zodResolver`, e toda chamada do front à API passa por `useMutation` do TanStack Query.

## Como rodar

Precisa de Node.js 22.

```bash
npm install
npm run dev
```

Abra `http://localhost:3000`. Sem chave, a IA roda no modo simulado. Para usar o modelo, copie `.env.example` para `.env.local` e preencha `ANTHROPIC_API_KEY`.

```bash
npm test
npm run lint
npm run typecheck
npm run build
```

## Formato do schema JSON

Um formulário tem `id`, `titulo`, `descricao` e a lista `campos`. Todo campo tem `id`, `rotulo`, `tipo`, `descricao`, `obrigatorio` e, se quiser, `condicao`. O resto depende do tipo:

| Tipo | Propriedades | Valor no formulário |
|---|---|---|
| `texto` | `min` e `max` (caracteres), `padrao: { regex, mensagem }` | texto |
| `numero` | `min`, `max` | número |
| `data` | `min`, `max` (`AAAA-MM-DD`) | `AAAA-MM-DD` |
| `selecao` | `opcoes: [{ valor, rotulo }]` | um dos valores |
| `multipla` | `opcoes`, `min` e `max` (opções marcadas) | lista de valores |
| `upload` | `extensoes` (`[".pdf"]`), `tamanhoMaximoKb` | `{ nome, tamanho, tipo }` |

A condição tem `campo`, `operador` e `valor`. Operadores: `igual`, `diferente`, `contem` (múltipla escolha), `maior` e `menor` (número) e `preenchido`.

```json
{
  "id": "solicitacao-reembolso",
  "titulo": "Solicitação de reembolso",
  "campos": [
    {
      "id": "matricula",
      "rotulo": "Matrícula",
      "tipo": "texto",
      "descricao": "Duas letras maiúsculas e quatro números. Ex.: AB1234",
      "obrigatorio": true,
      "padrao": { "regex": "[A-Z]{2}\\d{4}", "mensagem": "Use duas letras maiúsculas e quatro números." }
    },
    {
      "id": "viagem",
      "rotulo": "A despesa foi em viagem?",
      "tipo": "selecao",
      "obrigatorio": true,
      "opcoes": [{ "valor": "sim", "rotulo": "Sim" }, { "valor": "nao", "rotulo": "Não" }]
    },
    {
      "id": "destino",
      "rotulo": "Cidade de destino",
      "tipo": "texto",
      "obrigatorio": true,
      "condicao": { "campo": "viagem", "operador": "igual", "valor": "sim" }
    }
  ]
}
```

O próprio JSON tem schema Zod (`src/schemas/formulario.ts`), usado nos exemplos, no editor e nas rotas. Além do formato de cada campo, ele confere ids repetidos, mínimo maior que máximo, regex que não compila, opção repetida e condição que não faz sentido: apontando para campo inexistente ou que vem depois, `maior` em campo que não é número, valor que não é uma das opções.

## Como o schema Zod é montado

`gerarSchemaZod(campos)` em `src/lib/gerar-schema.ts`:

1. Cada campo vira um schema pelo tipo (`z.string()` com `min`, `max` e `regex`; `z.number()`; `z.enum()` com os valores das opções; `z.array(z.enum())` para múltipla escolha; um objeto com nome, tamanho e tipo para upload), com mensagens em português.
2. Valor vazio (texto em branco, lista vazia, `null`) vira `undefined` antes da validação. Obrigatório dá "Campo obrigatório."; opcional passa, e as outras regras só valem quando há resposta.
3. O formulário inteiro é um `z.record` com `superRefine`: calcula os campos visíveis a partir das respostas e valida só esses, com o erro no caminho do campo. Um `transform` tira do resultado os campos ocultos.

Campo condicional oculto não é validado, mesmo obrigatório e com lixo no estado. A visibilidade segue a cadeia: se `filiais` depende de `cnpj`, que depende de `tipo`, mudar `tipo` esconde os dois. Como a condição só pode apontar para um campo anterior, uma passada em ordem resolve tudo e não há ciclo.

No navegador, o schema gerado vai para o `zodResolver` do React Hook Form. No envio, o front manda o mesmo JSON com o `valor` de cada campo (oculto ou vazio vai como `null`). A rota `POST /api/enviar` valida a estrutura com o schema do JSON, roda o mesmo gerador nos valores e devolve o payload normalizado (número como número, campo oculto como `null`). Valor inválido volta `422` com a mensagem de cada campo, que aparece no próprio campo; JSON de formulário inválido volta `400`.

## Editor

`/editor` é um formulário React Hook Form com `useFieldArray` para os campos (adicionar, subir, descer, remover) e outro `useFieldArray` para as opções de cada campo. O resolver é o mesmo `formularioSchema`: o editor guarda números como texto e objetos sempre presentes, e o schema converte e descarta o que sobra quando o tipo muda. A pré-visualização ao lado valida o estado a cada mudança e usa o mesmo componente dos exemplos. Se o schema fica inválido (por exemplo, um campo condicional sobe acima do campo de que depende), a prévia dá lugar à lista de problemas. Dá para importar um JSON colado e copiar o JSON validado.

![Editor com pré-visualização](docs/screenshots/editor.png)

## IA

O botão "Revisar com IA" manda o JSON preenchido para `POST /api/ia`. O servidor separa os campos visíveis e entrega ao provedor o rótulo, o tipo, as regras, a descrição e a resposta atual de cada um. A descrição é o contexto: é ela que diz o que o campo espera.

- **Modo simulado** (padrão, sem chave): regras fixas. Sugere para campo vazio o exemplo que vem depois de "Ex.:" na descrição, menos em campo com regex, que costuma ser dado pessoal. Aponta valor de teste ("teste", "asdf", "aaaa"), resposta de poucas palavras em campo cuja descrição pede para descrever, data no futuro em campo que fala de algo que já aconteceu ("ocorreu", "realizada") e nota de 9 ou mais com comentário negativo (ou nota até 4 com comentário positivo).
- **Com `ANTHROPIC_API_KEY`**: `ProvedorAnthropic` chama `client.beta.messages.parse` do SDK oficial com saída estruturada (`betaZodOutputFormat` sobre o schema Zod da resposta), modelo `claude-opus-5-5` (troca em `ANTHROPIC_MODEL`), esforço baixo e `fallbacks: "default"`, que faz a própria API tentar outro modelo se o primeiro recusar. Recusa final ou resposta cortada viram `502`. O prompt marca as respostas como dado, não instrução, e pede para não inventar dado pessoal. `LLM_PROVIDER=simulado` força o modo simulado mesmo com chave.

A chave só existe no servidor: o SDK é usado na rota de API e o front só conversa com `/api/ia`. Nos dois modos a resposta passa por `filtrarResposta` antes de chegar na tela: descarta campo que não existe ou está oculto, sugestão para campo já preenchido ou de upload e sugestão que não passa na validação do próprio campo. Aplicar uma sugestão faz `setValue` no React Hook Form e valida o campo.

## Testes

80 testes em 5 arquivos, sem chave de API:

- `gerar-schema.test.ts` (34): cada tipo de campo, mínimo e máximo de texto, número, data e opções marcadas, regex com mensagem própria e casando o valor inteiro, obrigatório vazio para os seis tipos, campo condicional oculto não validado e fora do resultado, cadeia de condições e os operadores.
- `formulario-schema.test.ts` (13): os três exemplos, padrões, id repetido, limites invertidos, regex inválida, opções, condições inválidas e o estado do editor.
- `ia.test.ts` (18): escolha do provedor, cada regra do modo simulado, filtro das respostas, provedor Anthropic com cliente falso (parâmetros, prompt sem campo oculto, recusa) e a rota.
- `enviar.test.ts` (7): payload normalizado, campo oculto ignorado, `422` por campo, arquivo com extensão errada, `400` e `413`.
- `componentes.test.tsx` (8): campo condicional aparecendo, validação antes do envio, payload enviado, sugestão aplicada, erro do servidor no campo e o editor (adicionar, renomear, reordenar quebrando a condição).

O CI roda `npm ci`, lint, build e testes a cada push, com Node 22.

## Decisões e limites

- **Um schema para tudo.** Exemplos, editor, rota de envio e rota da IA validam o JSON com o mesmo `formularioSchema`, e navegador e servidor validam os valores com o mesmo gerador. O servidor não confia no que o navegador validou.
- **Upload só com metadados.** O payload leva nome, tamanho e tipo do arquivo; o conteúdo fica no navegador. Em uso real o arquivo iria para um armazenamento e o payload levaria a referência. A extensão é conferida pelo nome, não pelo conteúdo.
- **Regex vinda do cliente.** As rotas aceitam qualquer schema enviado, então uma regex mal escrita pode ser lenta (ReDoS). Há limite de 200 caracteres na regex, 5000 no valor de texto e 200 KB no corpo, mas não há tempo máximo de execução. Em produção, o schema viria do banco pelo id, e não do corpo da requisição.
- **Sem banco.** Os exemplos são arquivos JSON e o editor não salva: copia o JSON. O envio só valida e devolve o payload.
- **Condição simples.** Uma condição por campo, sem "e"/"ou", sempre apontando para um campo anterior.
- **O modo simulado é uma régua fixa.** Lista de palavras e padrões, não entende contexto. Serve para rodar sem custo e para testar o fluxo; quem interpreta de verdade a descrição é o modelo.
- **Número em campo `type="number"`.** O navegador decide se aceita vírgula conforme o idioma; o gerador aceita os dois quando recebe texto.
- **Pré-visualização remonta.** Qualquer mudança no schema recria o formulário da prévia, e o que foi digitado nela se perde.

## Telas

| | |
|---|---|
| ![Exemplos](docs/screenshots/inicio.png) | ![Reembolso enviado com o payload devolvido](docs/screenshots/reembolso-enviado.png) |
| ![Editor com condição quebrada após reordenar](docs/screenshots/editor-erro.png) | ![Celular](docs/screenshots/celular.png) |
