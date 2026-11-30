# AGENTS.md

## Visão geral

- Este repositório contém um protótipo de sistema de matrículas públicas com backend em Java + Spring Boot e frontend estático em HTML/CSS/JS.
- O backend fica em `backend/` e usa Maven com Spring Boot 3.5.16 e Java 25.
- O frontend fica em `frontend/` e deve ser servido via HTTP; não abra os arquivos diretamente com `file://`.
- A documentação principal do produto está em [README.md](README.md) e o fluxo de bootstrap/admin em [docs/GUIA-ADMIN.md](docs/GUIA-ADMIN.md).

## Comandos essenciais

- Iniciar o backend:
  - Configure `JAVA_HOME` para um JDK 25 no Windows; o `mvn` do PATH pode apontar para uma versão antiga do Java.
  - `cd backend && mvn spring-boot:run`
- Iniciar o frontend localmente:
  - `cd frontend && node server.js`
  - ou `cd frontend && python -m http.server 8000`, se Python estiver instalado.
  - abrir `http://localhost:8000`
- Banco padrão local (H2):
  - a API cria o banco persistente em `backend/data` automaticamente.
- PostgreSQL local (opcional):
  - `set DB_URL=jdbc:postgresql://localhost:5432/simep`
  - `set DB_USER=postgres`
  - `set DB_PASSWORD=sua_senha`
  - `mvn spring-boot:run -Dspring-boot.run.profiles=postgres`
- SMS/Twilio (somente para testes de envio):
  - `SIMEP_TWILIO_ACCOUNT_SID`, `SIMEP_TWILIO_AUTH_TOKEN`, `SIMEP_TWILIO_FROM`

## Estrutura do projeto

- `backend/src/main/java/`: classes do backend, incluindo controllers, services, modelos, segurança e repositórios.
- `backend/src/test/java/`: testes do Spring Boot.
- `backend/pom.xml`: configuração com dependências do projeto (Spring Boot, JPA, security, OpenAPI, PDF, Twilio em alguns pontos do código).
- `frontend/`: páginas e assets do cliente; páginas principais em `index.html`, `painel.html`, `cadastro.html` etc.
- `docs/`: documentação de administração e guias operacionais.

## Convenções de negócio e ambiente

- O cadastro público cria apenas usuários do tipo `RESPONSAVEL`.
- A criação de usuários institucionais (`GESTAO` e `ESCOLA`) exige fluxo administrativo específico, com bootstrap para gestão e criação posterior via painel.
- O bootstrap de gestão usa a variável de ambiente `SIMEP_GESTAO_BOOTSTRAP_KEY`; siga o processo descrito em [docs/GUIA-ADMIN.md](docs/GUIA-ADMIN.md).
- A API usa `localhost:8080` por padrão para o backend; o frontend fica em `localhost:8000` ou `5500` quando servido pelo Live Server.
- Este é um protótipo acadêmico e não deve ser tratado como pronto para produção sem reforços de segurança, persistência e governança.

## Diretrizes de trabalho para agentes

- Mantenha mudanças consistentes com o padrão do projeto: controller/service/repository e pages estáticas na camada frontend.
- Quando alterar endpoints, alinhe o frontend e o backend para manter a integração funcional.
- Prefira verificações focadas no comportamento afetado; o projeto tem testes de backend, mas a validação mais prática costuma ser iniciar a aplicação e validar o fluxo relevante.
- Antes de alterar regras de papel/permissão, consulte o guia administrativo e confirme se o comportamento esperado é de desenvolvimento local.
- Não adicione dependências ou padrões de infra sem necessidade; o projeto é simples e funcionalmente orientado a protótipo.

## Referências úteis

- [README.md](README.md)
- [docs/GUIA-ADMIN.md](docs/GUIA-ADMIN.md)
- [backend/pom.xml](backend/pom.xml)
