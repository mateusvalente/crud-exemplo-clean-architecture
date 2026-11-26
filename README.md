# CRUD de produtos com Node.js e Clean Architecture

Exemplo didático com API REST, SQLite e uma interface web para cadastrar, consultar, editar e excluir produtos. Usa Node.js 24 e módulos nativos.

## Rodar com Docker Compose

Na pasta do projeto, com o Docker em execução:

```sh
docker compose up -d --wait --wait-timeout 120
docker compose ps -a
```

Abra [http://127.0.0.1:3000](http://127.0.0.1:3000). Cadastre **Caderno d'água <Edição Especial>** por **49,90**. Edite o preço, recarregue a página para conferir a persistência e exclua o registro. Os sinais de menor e maior aparecem como parte do nome.

| Montagem | Como funciona |
| --- | --- |
| `./ → /app` | Bind mount somente leitura. O Node executa diretamente os arquivos do projeto. Reinicie com `docker compose restart app` após editar o código. |
| `sqlite → /data` | Volume nomeado com `nocopy: true`. O serviço `init-data` ajusta as permissões e termina. A aplicação roda com o usuário `node`. |

O Compose usa a imagem oficial do Node diretamente. `docker compose down` para o serviço e preserva os dados. Um novo `docker compose up -d --wait` volta a usar o mesmo volume.

Execute os testes em um contêiner com o banco dos testes em memória:

```sh
docker compose run --rm --no-deps app npm test
```

Para testar sem Docker, use Node.js 24.14 ou superior da série 24:

```sh
npm test
npm start
```

Nesse modo o SQLite fica em `./data/products.sqlite`.

## API

| Método | Caminho | Resultado |
| --- | --- | --- |
| GET | `/health` | Estado da aplicação, 200 |
| POST | `/api/products` | Cadastro, 201 com cabeçalho `Location` |
| GET | `/api/products?limit=20&offset=0` | Lista paginada, 200 |
| GET | `/api/products/{id}` | Consulta por UUID, 200 |
| PUT | `/api/products/{id}` | Atualização completa, 200 |
| DELETE | `/api/products/{id}` | Exclusão, 204 |

Envie `Content-Type: application/json` no cadastro e na atualização.

```json
{
  "name": "Caderno universitário",
  "priceCents": 4990
}
```

## Clean Architecture

| Pasta | Responsabilidade |
| --- | --- |
| `src/domain/` | Regras e validação de produto. |
| `src/application/` | Casos de uso e contrato com o repositório. Recebe a implementação por injeção de dependência. |
| `src/infrastructure/` | Implementação do repositório com SQLite. |
| `src/interfaces/http/` | Rotas, leitura do JSON, paginação, cabeçalhos e tradução dos erros para HTTP. |
| `src/main.js` | Conecta as implementações e inicializa a aplicação. |

## Controles demonstrados

- **SQL injection.** O repositório prepara SQL fixo com marcadores `?` e passa os valores separadamente ao driver SQLite. O padrão vale também para o ID, o limite e o deslocamento da listagem.
- **XSS.** A interface cria elementos e escreve dados com `textContent` ou `value`. A política CSP limita os scripts à própria origem e bloqueia scripts inline.
- **Validação.** A API aceita apenas os campos esperados, valida UUID e paginação e limita o JSON a 4 KiB. Preços em centavos inteiros evitam arredondamento em cálculos monetários.
- **Acesso local.** A porta é publicada no loopback. A API valida o cabeçalho Host e rejeita origens externas nas rotas de escrita. O escopo é uma demonstração local sem contas de usuário.

### Referências

- [OWASP — SQL Injection Prevention](https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html)
- [OWASP — Cross Site Scripting Prevention](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html)
- [Node.js 24 — SQLite](https://nodejs.org/download/release/latest-v24.x/docs/api/sqlite.html)
- [Docker Compose — Volumes](https://docs.docker.com/reference/compose-file/volumes/)
