const usuario = JSON.parse(sessionStorage.getItem('simep_usuario') || 'null');
const token = sessionStorage.getItem('simep_token');
const $ = selector => document.querySelector(selector);
const equipe = ['ESCOLA', 'GESTAO'].includes(usuario?.papel);
const turmaCollator = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' });
const ordenarTurmas = classes => [...classes].sort((first, second) => turmaCollator.compare(first.nome, second.nome));
const turnos = [['MANHA', 'Manhã'], ['TARDE', 'Tarde'], ['NOITE', 'Noite']];
const rotuloTurno = turno => turnos.find(([value]) => value === turno)?.[1] || 'Turno não informado';
const rotulosDocumento = {
	RG_CPF: 'RG/CPF',
	CERTIDAO_NASCIMENTO: 'Certidão de nascimento',
	COMPROVANTE_ENDERECO: 'Comprovante de endereço',
	HISTORICO_ESCOLAR: 'Histórico escolar'
};
let escolasAtuais = [];
let matriculasAtuais = [];
let matriculaComprovanteAtual = null;

if (!token || !usuario || !['RESPONSAVEL', 'ESCOLA', 'GESTAO'].includes(usuario.papel)) {
	sessionStorage.clear();
	location.href = 'index.html';
}

const msg = text => {
	$('#msg').textContent = text;
};

$('#ola').textContent = `Olá, ${usuario.nome} (${usuario.papel})`;
$('#responsavel').hidden = equipe;
$('#gestao').hidden = !equipe;
$('#gestaoContas').hidden = usuario.papel !== 'GESTAO';

if (equipe) {
	$('#papelEquipe').textContent = usuario.papel === 'GESTAO' ? 'Gestão da rede' : 'Administração escolar';
	$('#tituloEquipe').textContent = usuario.papel === 'GESTAO' ? 'Ambiente de gestão' : 'Ambiente da escola';
	$('#descricaoSolicitacoes').textContent = 'Analise pedidos e acompanhe as decisões de matrícula';
}

$('#sair').onclick = async () => {
	try {
		await api('/auth/logout', { method: 'POST' });
	} catch (error) {
		msg(error.message);
	} finally {
		sessionStorage.clear();
		location.href = 'index.html';
	}
};

function escapeHtml(value) {
	return String(value).replace(/[&<>"']/g, character => ({
		'&': '&amp;',
		'<': '&lt;',
		'>': '&gt;',
		'"': '&quot;',
		"'": '&#39;'
	})[character]);
}

function addEditField(form, labelText, name, value, type = 'text') {
	const label = document.createElement('label');
	label.textContent = labelText;
	const input = document.createElement('input');
	input.name = name;
	input.type = type;
	input.value = value ?? '';
	input.required = true;
	if (type === 'number') input.min = '1';
	label.append(input);
	form.append(label);
	return input;
}

function addEditActions(form, onCancel) {
	const actions = document.createElement('div');
	actions.className = 'inline-edit-actions';
	const save = document.createElement('button');
	save.type = 'submit';
	save.textContent = 'Salvar';
	const cancel = document.createElement('button');
	cancel.type = 'button';
	cancel.className = 'secondary';
	cancel.textContent = 'Cancelar';
	cancel.onclick = onCancel;
	actions.append(save, cancel);
	form.append(actions);
	return save;
}

function renderMyData(profile) {
	$('#meuNome').textContent = profile.nome || '';
	$('#meuEmail').textContent = profile.email || '';
	$('#meuCpf').textContent = profile.cpf || '';
	$('#meuTelefone').textContent = profile.telefone || 'Não informado';
	$('#perfilNome').value = profile.nome || '';
	$('#perfilEmail').value = profile.email || '';
	$('#perfilCpf').value = profile.cpf || '';
	$('#perfilTelefone').value = profile.telefone || '';
}

async function carregarMeuPerfil() {
	const profile = await api('/auth/perfil');
	Object.assign(usuario, profile);
	sessionStorage.setItem('simep_usuario', JSON.stringify(usuario));
	renderMyData(profile);
}

function beginSchoolEdit(school, article) {
	const form = document.createElement('form');
	form.className = 'inline-edit';
	const name = addEditField(form, 'Nome da escola', 'nome', school.nome);
	addEditField(form, 'Endereço', 'endereco', school.endereco, 'text').required = false;
	const save = addEditActions(form, () => carregar());
	form.onsubmit = async event => {
		event.preventDefault();
		save.disabled = true;
		try {
			await api(`/escolas/${school.id}`, {
				method: 'PUT',
				body: JSON.stringify(Object.fromEntries(new FormData(form)))
			});
			msg('Escola atualizada.');
			await carregar();
		} catch (error) {
			msg(error.message);
			save.disabled = false;
		}
	};
	article.replaceChildren(form);
	name.focus();
}

function beginClassEdit(schoolClass, listItem) {
	const form = document.createElement('form');
	form.className = 'inline-edit class-edit';
	const name = addEditField(form, 'Nome da turma', 'nome', schoolClass.nome);
	const turnoLabel = document.createElement('label');
	turnoLabel.textContent = 'Turno';
	const turnoSelect = document.createElement('select');
	turnoSelect.name = 'turno';
	turnoSelect.required = true;
	turnoSelect.add(new Option('Selecione um turno', ''));
	for (const [value, label] of turnos) turnoSelect.add(new Option(label, value));
	turnoSelect.value = schoolClass.turno || '';
	turnoLabel.append(turnoSelect);
	form.append(turnoLabel);
	const schoolLabel = document.createElement('label');
	schoolLabel.textContent = 'Escola';
	const schoolSelect = document.createElement('select');
	schoolSelect.name = 'escolaId';
	schoolSelect.required = true;
	for (const school of escolasAtuais) schoolSelect.add(new Option(school.nome, school.id));
	schoolSelect.value = String(schoolClass.escola.id);
	schoolLabel.append(schoolSelect);
	form.append(schoolLabel);
	addEditField(form, 'Vagas', 'vagas', schoolClass.vagas, 'number');
	const save = addEditActions(form, () => carregar());
	form.onsubmit = async event => {
		event.preventDefault();
		save.disabled = true;
		const data = Object.fromEntries(new FormData(form));
		data.escolaId = Number(data.escolaId);
		data.vagas = Number(data.vagas);
		try {
			await api(`/turmas/${schoolClass.id}`, { method: 'PUT', body: JSON.stringify(data) });
			msg('Turma atualizada.');
			await carregar();
		} catch (error) {
			msg(error.message);
			save.disabled = false;
		}
	};
	listItem.replaceChildren(form);
	name.focus();
}

function fillSchoolSelect(selector, schools) {
	const select = $(selector);
	const selected = select.value;
	select.replaceChildren(new Option('Selecione uma escola', ''));
	for (const school of schools) {
		select.add(new Option(school.nome, school.id));
	}
	if (schools.some(school => String(school.id) === selected)) {
		select.value = selected;
	}
}

async function carregarTurmas() {
	const schoolId = $('#escolas').value;
	const classSelect = $('#turmas');
	classSelect.replaceChildren(new Option('Selecione uma turma', ''));
	$('#matriculaDocumentos').hidden = true;
	$('#matriculaDocumentos').disabled = true;
	if (!schoolId) return;

	const classes = ordenarTurmas(await api(`/escolas/${schoolId}/turmas`))
		.filter(schoolClass => schoolClass.vagasDisponiveis > 0);
	if (classes.length === 0) {
		classSelect.replaceChildren(new Option('Nenhuma turma com vagas disponíveis', ''));
		return;
	}
	for (const schoolClass of classes) {
		const spots = schoolClass.vagasDisponiveis === 1 ? '1 vaga disponível' : `${schoolClass.vagasDisponiveis} vagas disponíveis`;
		classSelect.add(new Option(`${schoolClass.nome} · ${rotuloTurno(schoolClass.turno)} — ${spots}`, schoolClass.id));
	}
}

async function renderSchools(schools, enrollments) {
	const list = $('#unidadesList');
	list.replaceChildren();

	if (schools.length === 0) {
		const empty = document.createElement('p');
		empty.className = 'empty-state';
		empty.textContent = 'Nenhuma escola cadastrada.';
		list.append(empty);
		return 0;
	}

	const classGroups = await Promise.all(schools.map(async school => ({
		school,
		classes: ordenarTurmas(await api(`/escolas/${school.id}/turmas`))
	})));

	for (const { school, classes } of classGroups) {
		const article = document.createElement('article');
		article.className = 'school-row';

		const heading = document.createElement('div');
		heading.className = 'school-row-heading';
		const title = document.createElement('h3');
		title.textContent = school.nome;
		const address = document.createElement('p');
		address.textContent = school.endereco || 'Endereço não informado';
		const editSchool = document.createElement('button');
		editSchool.type = 'button';
		editSchool.className = 'secondary';
		editSchool.textContent = 'Editar escola';
		editSchool.onclick = () => beginSchoolEdit(school, article);
		heading.append(title, address, editSchool);

		const classList = document.createElement('ul');
		classList.className = 'class-list';
		if (classes.length === 0) {
			const emptyClass = document.createElement('li');
			emptyClass.textContent = 'Nenhuma turma cadastrada';
			classList.append(emptyClass);
		}

		for (const schoolClass of classes) {
			const approved = enrollments.filter(enrollment =>
				enrollment.turma.id === schoolClass.id && enrollment.status === 'APROVADA').length;
			const item = document.createElement('li');
			item.className = 'class-row';
			const details = document.createElement('span');
			details.textContent = `${schoolClass.nome} · ${rotuloTurno(schoolClass.turno)} · ${approved}/${schoolClass.vagas} vagas ocupadas`;
			const editClass = document.createElement('button');
			editClass.type = 'button';
			editClass.className = 'secondary';
			editClass.textContent = 'Editar';
			editClass.onclick = () => beginClassEdit(schoolClass, item);
			item.append(details, editClass);
			classList.append(item);
		}

		article.append(heading, classList);
		list.append(article);
	}

	return classGroups.reduce((total, group) => total + group.classes.length, 0);
}

function renderRequests() {
	const list = $('#solicitacoes');
	const query = $('#buscaSolicitacao').value.trim().toLocaleLowerCase('pt-BR');
	const statusFilter = $('#filtroStatus').value;
	list.replaceChildren();

	const filtered = matriculasAtuais.filter(enrollment => {
		const searchable = `${enrollment.id} ${enrollment.aluno.nome} ${enrollment.turma.nome} ${enrollment.turma.escola.nome}`
			.toLocaleLowerCase('pt-BR');
		return (statusFilter === 'TODAS' || enrollment.status === statusFilter) && searchable.includes(query);
	});

	if (filtered.length === 0) {
		const empty = document.createElement('p');
		empty.className = 'empty-state';
		empty.textContent = matriculasAtuais.length ? 'Nenhuma solicitação corresponde aos filtros.' : 'Nenhuma solicitação encontrada.';
		list.append(empty);
		return;
	}

	for (const enrollment of filtered) {
		const article = document.createElement('article');
		article.className = 'request-row';
		const details = document.createElement('div');
		details.className = 'request-details';
		const title = document.createElement('h3');
		title.textContent = enrollment.aluno.nome;
		const metadata = document.createElement('p');
		metadata.textContent = `Protocolo ${enrollment.id} · ${enrollment.turma.escola.nome} / ${enrollment.turma.nome}`;
		const status = document.createElement('span');
		status.className = `status status-${enrollment.status.toLowerCase()}`;
		status.textContent = enrollment.status;
		details.append(title, metadata);
		if (enrollment.status?.toUpperCase() === 'REJEITADA') {
			const justification = document.createElement('p');
			justification.className = 'rejection-reason';
			justification.textContent = enrollment.justificativaRejeicao?.trim()
				? `Justificativa da rejeição: ${enrollment.justificativaRejeicao}`
				: 'Esta rejeição não possui justificativa registrada.';
			details.append(justification);
		}
		if (enrollment.status?.toUpperCase() === 'CANCELADA' && enrollment.justificativaCancelamento) {
			const cancellationReason = document.createElement('p');
			cancellationReason.className = 'rejection-reason';
			cancellationReason.textContent = `Justificativa do cancelamento: ${enrollment.justificativaCancelamento}`;
			details.append(cancellationReason);
		}

		const actions = document.createElement('div');
		actions.className = 'request-actions';
		const availableActions = equipe && enrollment.status === 'PENDENTE'
			? ['APROVADA', 'REJEITADA']
			: !equipe && enrollment.status === 'PENDENTE' ? ['CANCELADA']
				: equipe && enrollment.status === 'APROVADA' ? ['CANCELADA'] : [];

		for (const nextStatus of availableActions) {
			const button = document.createElement('button');
			button.type = 'button';
			button.className = nextStatus === 'REJEITADA' || nextStatus === 'CANCELADA' ? 'secondary' : '';
			button.textContent = nextStatus === 'APROVADA' ? 'Aprovar' : nextStatus === 'REJEITADA' ? 'Rejeitar'
				: equipe ? 'Cancelar matrícula' : 'Cancelar solicitação';
			button.onclick = () => updateStatus(enrollment.id, nextStatus);
			actions.append(button);
		}
		if (['APROVADA', 'REJEITADA', 'CANCELADA'].includes(enrollment.status)) {
			const retryButton = document.createElement('button');
			retryButton.type = 'button';
			retryButton.className = 'secondary';
			retryButton.textContent = 'Reenviar WhatsApp';
			retryButton.onclick = () => reenviarWhatsApp(enrollment.id, retryButton);
			actions.append(retryButton);
		}

		if (enrollment.status === 'APROVADA') {
			const receiptButton = document.createElement('button');
			receiptButton.type = 'button';
			receiptButton.className = 'secondary';
			receiptButton.textContent = 'Ver comprovante';
			receiptButton.onclick = () => showReceipt(enrollment.id);
			actions.append(receiptButton);
		}

		const documents = document.createElement('div');
		documents.className = 'request-documents';
		documents.hidden = true;
		if (equipe) {
			const documentsButton = document.createElement('button');
			documentsButton.type = 'button';
			documentsButton.className = 'secondary';
			documentsButton.textContent = 'Ver documentos';
			documentsButton.onclick = () => toggleEnrollmentDocuments(enrollment.id, documentsButton, documents);
			actions.append(documentsButton);
		}

		article.append(details, status, actions, documents);
		list.append(article);
	}
}

async function toggleEnrollmentDocuments(id, button, container) {
	if (!container.hidden) {
		container.hidden = true;
		return;
	}

	button.disabled = true;
	try {
		const documents = await api(`/matriculas/${id}/documentos`);
		container.replaceChildren();
		if (documents.length === 0) {
			const empty = document.createElement('span');
			empty.textContent = 'Nenhum documento anexado.';
			container.append(empty);
		}
		for (const documentInfo of documents) {
			const download = document.createElement('button');
			download.type = 'button';
			download.className = 'secondary';
			download.textContent = `${rotulosDocumento[documentInfo.tipo] || documentInfo.tipo}: ${documentInfo.nomeOriginal}`;
			download.onclick = async () => {
				try {
					await baixarArquivo(`/matriculas/${id}/documentos/${documentInfo.tipo}`, documentInfo.nomeOriginal);
				} catch (error) {
					msg(error.message);
				}
			};
			container.append(download);
		}
		container.hidden = false;
	} catch (error) {
		msg(error.message);
	} finally {
		button.disabled = false;
	}
}

async function updateStatus(id, status) {
	let justificativaRejeicao;
	let justificativaCancelamento;
	if (status === 'REJEITADA') {
		justificativaRejeicao = await solicitarJustificativa('Justificar rejeição', 'Justificativa da rejeição', 'Confirmar rejeição');
		if (justificativaRejeicao === null) return;
		if (!justificativaRejeicao.trim()) {
			msg('A justificativa é obrigatória para rejeitar a matrícula.');
			return;
		}
	}
	if (status === 'CANCELADA' && equipe) {
		justificativaCancelamento = await solicitarJustificativa(
			'Cancelar matrícula aprovada', 'Justificativa do cancelamento', 'Confirmar cancelamento');
		if (justificativaCancelamento === null) return;
		if (!justificativaCancelamento.trim()) {
			msg('A justificativa é obrigatória para cancelar a matrícula aprovada.');
			return;
		}
	}
	try {
		const result = await api(`/matriculas/${id}/status`, {
			method: 'PATCH',
			body: JSON.stringify({ status, justificativaRejeicao, justificativaCancelamento })
		});
		msg(['APROVADA', 'REJEITADA', 'CANCELADA'].includes(status) && !result.whatsAppEnviado
			? 'Status atualizado, mas o WhatsApp não foi enviado. Verifique a configuração do bridge Baileys.'
			: 'Status da solicitação atualizado.');
		await carregar();
	} catch (error) {
		msg(error.message);
	}
}

async function reenviarWhatsApp(id, button) {
	if (!window.confirm('Reenviar a atualização da matrícula para o WhatsApp cadastrado?')) return;
	button.disabled = true;
	try {
		const result = await api(`/matriculas/${id}/reenviar-whatsapp`, { method: 'POST' });
		msg(result.whatsAppEnviado
			? 'Notificação reenviada ao WhatsApp cadastrado.'
			: 'Não foi possível enviar. Confira o telefone e a conexão do bridge Baileys.');
	} catch (error) {
		msg(error.message);
	} finally {
		button.disabled = false;
	}
}

function solicitarJustificativa(titulo, rotulo, confirmacao) {
	const dialog = $('#justificativaRejeicaoDialog');
	const form = $('#justificativaRejeicaoForm');
	const input = $('#justificativaRejeicaoInput');
	$('#tituloJustificativa').textContent = titulo;
	$('#rotuloJustificativa').textContent = rotulo;
	form.querySelector('[type="submit"]').textContent = confirmacao;
	input.value = '';
	dialog.showModal();
	input.focus();

	return new Promise(resolve => {
		form.onsubmit = event => {
			event.preventDefault();
			if (!form.reportValidity()) return;
			dialog.close('confirmar');
		};
		$('#cancelarRejeicao').onclick = () => dialog.close('cancelar');
		dialog.addEventListener('close', () => {
			resolve(dialog.returnValue === 'confirmar' ? input.value : null);
		}, { once: true });
	});
}

async function showReceipt(id) {
	try {
		const receipt = await api(`/matriculas/${id}/comprovante`);
		const requestedAt = new Date(receipt.solicitadaEm);
		const details = [
			['Protocolo', receipt.numeroProtocolo],
			['Matrícula', receipt.numeroMatricula],
			['Aluno', receipt.nomeCompletoAluno],
			['Escola', receipt.escola],
			['Turma', receipt.turma],
			['Turno', receipt.turno],
			['Situação', receipt.status],
			['Solicitada em', Number.isNaN(requestedAt.getTime()) ? receipt.solicitadaEm : requestedAt.toLocaleString('pt-BR')]
		];
		const detailsList = $('#comprovanteDetalhes');
		detailsList.replaceChildren();
		for (const [labelText, value] of details) {
			const label = document.createElement('dt');
			label.textContent = labelText;
			const detail = document.createElement('dd');
			detail.textContent = value || 'Não informado';
			detailsList.append(label, detail);
		}

		const qrCode = $('#comprovanteQr');
		qrCode.hidden = !receipt.qrCodeDataUri;
		qrCode.src = receipt.qrCodeDataUri || '';
		const validationLink = $('#comprovanteValidacao');
		validationLink.hidden = !receipt.urlAutenticidade;
		if (receipt.urlAutenticidade) validationLink.href = receipt.urlAutenticidade;
		$('#comprovanteErro').hidden = true;
		matriculaComprovanteAtual = id;
		$('#comprovanteDialog').showModal();
	} catch (error) {
		msg(error.message);
	}
}

$('#fecharComprovante').onclick = () => $('#comprovanteDialog').close();
$('#baixarComprovante').onclick = async () => {
	if (matriculaComprovanteAtual === null) return;

	const button = $('#baixarComprovante');
	const errorMessage = $('#comprovanteErro');
	button.disabled = true;
	errorMessage.hidden = true;
	try {
		await baixarArquivo(
			`/matriculas/${matriculaComprovanteAtual}/comprovante.pdf`,
			`comprovante-matricula-${matriculaComprovanteAtual}.pdf`
		);
	} catch (error) {
		errorMessage.textContent = error.message;
		errorMessage.hidden = false;
	} finally {
		button.disabled = false;
	}
};

async function carregar() {
	try {
		const [schools, enrollments] = await Promise.all([
			api('/escolas'),
			api('/matriculas')
		]);
		escolasAtuais = schools;
		matriculasAtuais = enrollments;
		fillSchoolSelect('#escolas', schools);
		fillSchoolSelect('#escolasGestao', schools);

		if (equipe) {
			const classCount = await renderSchools(schools, enrollments);
			$('#totalEscolas').textContent = schools.length;
			$('#totalTurmas').textContent = classCount;
			$('#totalPendentes').textContent = enrollments.filter(item => item.status === 'PENDENTE').length;
			$('#totalAprovadas').textContent = enrollments.filter(item => item.status === 'APROVADA').length;
		} else {
			await carregarMeuPerfil();
			const students = await api('/alunos');
			const studentSelect = $('#alunos');
			studentSelect.replaceChildren(new Option('Selecione um estudante', ''));
			for (const student of students) studentSelect.add(new Option(student.nome, student.id));
			await carregarTurmas();
		}

		renderRequests();
	} catch (error) {
		msg(error.message);
	}
}

$('#escolas').onchange = () => carregarTurmas().catch(error => msg(error.message));
$('#turmas').addEventListener('change', () => {
	const fieldset = $('#matriculaDocumentos');
	fieldset.hidden = !$('#turmas').value;
	fieldset.disabled = !$('#turmas').value;
});
$('#buscaSolicitacao').addEventListener('input', renderRequests);
$('#filtroStatus').addEventListener('change', renderRequests);
$('#atualizar').onclick = () => carregar();

$('#editarPerfil').onclick = () => {
	$('#meusDadosVisualizacao').hidden = true;
	$('#perfilResponsavel').hidden = false;
	$('#perfilNome').focus();
};

$('#cancelarEdicaoPerfil').onclick = () => {
	renderMyData(usuario);
	$('#perfilResponsavel').hidden = true;
	$('#meusDadosVisualizacao').hidden = false;
};

$('#perfilResponsavel').onsubmit = async event => {
	event.preventDefault();
	const form = event.currentTarget;
	const submit = form.querySelector('button[type="submit"]');
	submit.disabled = true;
	try {
		const result = await api('/auth/perfil', {
			method: 'PUT',
			body: JSON.stringify(Object.fromEntries(new FormData(form)))
		});
		Object.assign(usuario, result);
		sessionStorage.setItem('simep_usuario', JSON.stringify(usuario));
		renderMyData(result);
		form.hidden = true;
		$('#meusDadosVisualizacao').hidden = false;
		msg('Dados atualizados.');
	} catch (error) {
		msg(error.message);
	} finally {
		submit.disabled = false;
	}
};

$('#matricula').addEventListener('submit', event => {
	if (!usuario.telefone?.trim()) {
		event.preventDefault();
		msg('Adicione seu telefone em Meus dados antes de solicitar matrícula.');
		$('#meusDadosVisualizacao').hidden = true;
		$('#perfilResponsavel').hidden = false;
		$('#perfilTelefone').focus();
	}
}, { capture: true });

for (const [selector, path] of [
	['#aluno', '/alunos'],
	['#escola', '/escolas'],
	['#turma', '/turmas'],
	['#contaEscola', '/auth/escolas']
]) {
	$(selector).onsubmit = async event => {
		event.preventDefault();
		const data = Object.fromEntries(new FormData(event.target));
		for (const key of ['alunoId', 'turmaId', 'escolaId', 'vagas']) {
			if (data[key]) data[key] = Number(data[key]);
		}

		try {
			await api(path, { method: 'POST', body: JSON.stringify(data) });
			event.target.reset();
			msg(path === '/auth/escolas' ? 'Acesso de escola criado. A pessoa já pode entrar pela aba Escola / Gestão.' : 'Operação realizada com sucesso.');
			await carregar();
		} catch (error) {
			msg(error.message);
		}
	};
}

$('#matricula').onsubmit = async event => {
	event.preventDefault();
	const form = event.currentTarget;
	const submit = form.querySelector('button[type="submit"]');
	submit.disabled = true;
	try {
		await api('/matriculas', { method: 'POST', body: new FormData(form) });
		form.reset();
		msg('Solicitação enviada com os documentos.');
		await carregar();
	} catch (error) {
		msg(error.message);
	} finally {
		submit.disabled = false;
	}
};

carregar();
