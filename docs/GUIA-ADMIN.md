# Provisionamento de contas Escola / Gestão

O cadastro público (`/api/auth/cadastro`) cria somente contas `RESPONSAVEL`. A primeira conta `GESTAO` usa uma chave de bootstrap configurada pelo operador; depois, a própria gestão cria usuários `ESCOLA` pelo painel. Nenhuma conta institucional pode ser criada escolhendo livremente um papel no cadastro público.

## Primeira conta GESTAO

1. No PowerShell que iniciará o backend, configure o JDK 25 se necessário e defina uma chave forte e privada:

	```powershell
	$env:JAVA_HOME = "C:\caminho\para\jdk-25"
	$env:Path = "$env:JAVA_HOME\bin;$env:Path"
	$env:SIMEP_GESTAO_BOOTSTRAP_KEY = "defina-uma-chave-local-forte"
	```

2. Inicie o backend nesse mesmo terminal para que ele receba a variável:

	```powershell
	cd backend
	mvn spring-boot:run
	```

3. Abra `http://localhost:8000`, escolha **Primeiro acesso de gestão**, informe a mesma chave e cadastre o usuário. O endpoint só aceita essa operação enquanto ainda não existir uma conta `GESTAO`; depois disso, o bootstrap é fechado.

## Contas ESCOLA

Entre com uma conta `GESTAO`, abra **Acessos da escola** no painel e cadastre nome, e-mail e senha temporária. A pessoa poderá entrar pela aba **Escola / Gestão** usando esse e-mail e senha.

## Instalações locais existentes

Se já houver usuários no H2 e você precisar promover um deles a `GESTAO`, também é possível usar o console local: abra `http://localhost:8080/h2-console` com JDBC URL `jdbc:h2:file:./data/simep`, usuário `sa` e senha vazia; execute `UPDATE USUARIOS SET PAPEL='GESTAO' WHERE EMAIL='gestao@exemplo.com';`, substituindo pelo e-mail cadastrado.

O H2 console e o bootstrap destinam-se somente ao desenvolvimento local. Não exponha o console nem compartilhe a chave de bootstrap em produção; use provisionamento administrativo apropriado e remova a variável após criar a primeira conta.
