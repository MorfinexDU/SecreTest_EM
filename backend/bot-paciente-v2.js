import TelegramBot from 'node-telegram-bot-api';
import dotenv from 'dotenv';
import https from 'https';
import {
  buscarHorariosLivres,
  criarOuBuscarPaciente,
  agendarHorario,
  buscarAgendamentoPaciente,
  cancelarAgendamento,
  buscarProfissionalPorCodigo,
  buscarPacientePorTelegram
} from './db.js';

// Ignorar erro de certificado SSL (apenas para desenvolvimento)
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

dotenv.config();

const bot = new TelegramBot(process.env.TELEGRAM_BOT_PACIENTE, { 
  polling: true,
  request: {
    agentOptions: {
      rejectUnauthorized: false
    }
  }
});

// Armazena estado da conversa (em produção, usar Redis)
const estados = {};

console.log('🤖 Bot de Pacientes (Multi-Profissional) iniciado!');

// Comando /start com código do profissional
bot.onText(/\/start (.+)/, async (msg, match) => {
  const chatId = msg.chat.id;
  const codigoProfissional = match[1];
  
  try {
    const profissional = await buscarProfissionalPorCodigo(codigoProfissional);
    
    if (!profissional) {
      bot.sendMessage(chatId, '❌ Profissional não encontrado. Verifique o link.');
      return;
    }
    
    // Verificar se paciente já existe
    const paciente = await buscarPacientePorTelegram(profissional.id, chatId.toString());
    
    if (paciente) {
      // Paciente já cadastrado
      bot.sendMessage(chatId,
        `👋 Olá ${paciente.nome}!\n\n` +
        `Bem-vindo de volta ao agendamento com ${profissional.nome}.\n\n` +
        '1️⃣ Agendar consulta\n' +
        '2️⃣ Remarcar consulta\n' +
        '3️⃣ Cancelar consulta\n' +
        '4️⃣ Ver meu agendamento'
      );
      estados[chatId] = { profissional, paciente };
    } else {
      // Novo paciente - pedir cadastro
      bot.sendMessage(chatId,
        `👋 Olá! Você foi indicado por:\n\n` +
        `👨‍⚕️ ${profissional.nome}\n` +
        `📋 ${profissional.especialidade}\n\n` +
        `Para agendar, preciso de alguns dados.\n\n` +
        `Qual seu nome completo?`
      );
      estados[chatId] = { 
        profissional, 
        acao: 'cadastro_nome'
      };
    }
  } catch (error) {
    console.error('Erro ao buscar profissional:', error);
    bot.sendMessage(chatId, '❌ Erro ao processar. Tente novamente.');
  }
});

// Comando /start sem código
bot.onText(/\/start$/, (msg) => {
  const chatId = msg.chat.id;
  bot.sendMessage(chatId,
    '❌ Link inválido.\n\n' +
    'Você precisa acessar o link fornecido pelo seu profissional.\n\n' +
    'Exemplo: t.me/SecreTestEM_bot?start=drjoao'
  );
});

// Processar mensagens
bot.on('message', async (msg) => {
  const chatId = msg.chat.id;
  const texto = msg.text;
  
  if (texto && texto.startsWith('/start')) return;
  
  const estado = estados[chatId];
  
  if (!estado) {
    bot.sendMessage(chatId,
      '❌ Sessão expirada.\n\n' +
      'Por favor, acesse novamente o link fornecido pelo seu profissional.'
    );
    return;
  }
  
  try {
    // Fluxo de cadastro
    if (estado.acao === 'cadastro_nome') {
      await processarCadastroNome(chatId, texto, estado);
    } else if (estado.acao === 'cadastro_telefone') {
      await processarCadastroTelefone(chatId, texto, estado);
    }
    // Fluxo de agendamento
    else if (!estado.acao) {
      await processarMenuPrincipal(chatId, texto, estado);
    } else if (estado.acao === 'agendando') {
      await processarEscolhaHorario(chatId, texto, estado);
    } else if (estado.acao === 'confirmando_agendamento') {
      await processarConfirmacaoAgendamento(chatId, texto, estado);
    } else if (estado.acao === 'confirmando_cancelamento') {
      await processarConfirmacaoCancelamento(chatId, texto, estado);
    }
  } catch (error) {
    console.error('Erro:', error);
    bot.sendMessage(chatId, '❌ Ocorreu um erro. Tente novamente.');
  }
});

// Funções de cadastro
async function processarCadastroNome(chatId, texto, estado) {
  estado.nome = texto;
  estado.acao = 'cadastro_telefone';
  
  bot.sendMessage(chatId, 'Qual seu telefone?\n\nExemplo: (11) 99999-9999');
}

async function processarCadastroTelefone(chatId, texto, estado) {
  const telefone = texto;
  
  // Criar paciente
  const paciente = await criarOuBuscarPaciente(
    estado.profissional.id,
    estado.nome,
    telefone,
    chatId.toString()
  );
  
  bot.sendMessage(chatId,
    `✅ Cadastro concluído!\n\n` +
    `📋 Nome: ${paciente.nome}\n` +
    `📞 Telefone: ${paciente.telefone}\n\n` +
    `Agora você pode agendar consultas com ${estado.profissional.nome}.\n\n` +
    '1️⃣ Agendar consulta\n' +
    '2️⃣ Ver meu agendamento'
  );
  
  estado.paciente = paciente;
  delete estado.acao;
  delete estado.nome;
}

// Funções de menu
async function processarMenuPrincipal(chatId, texto, estado) {
  if (texto === '1' || texto === '1️⃣') {
    const horarios = await buscarHorariosLivres(estado.profissional.id, 10);
    
    if (horarios.length === 0) {
      bot.sendMessage(chatId, '😔 Não há horários disponíveis no momento.');
      return;
    }
    
    let mensagem = `📅 Horários disponíveis com ${estado.profissional.nome}:\n\n`;
    horarios.forEach((h, i) => {
      const data = new Date(h.horario);
      mensagem += `${i + 1}. ${formatarData(data)}\n`;
    });
    mensagem += '\n💬 Digite o número do horário desejado:';
    
    bot.sendMessage(chatId, mensagem);
    estado.acao = 'agendando';
    estado.horarios = horarios;
    
  } else if (texto === '2' || texto === '2️⃣') {
    const agendamento = await buscarAgendamentoPaciente(estado.paciente.id);
    
    if (!agendamento) {
      bot.sendMessage(chatId, '❌ Você não possui agendamento ativo.');
      return;
    }
    
    bot.sendMessage(chatId,
      '📋 Seu agendamento atual:\n' +
      `📅 ${formatarData(new Date(agendamento.horario))}\n` +
      `👨‍⚕️ ${estado.profissional.nome}\n\n` +
      '⚠️ Para remarcar, primeiro cancele e depois agende novamente.\n' +
      'Digite 3 para cancelar.'
    );
    
  } else if (texto === '3' || texto === '3️⃣') {
    const agendamento = await buscarAgendamentoPaciente(estado.paciente.id);
    
    if (!agendamento) {
      bot.sendMessage(chatId, '❌ Você não possui agendamento ativo.');
      return;
    }
    
    bot.sendMessage(chatId,
      '⚠️ Confirma o cancelamento?\n' +
      `📅 ${formatarData(new Date(agendamento.horario))}\n\n` +
      '✅ Digite SIM para confirmar\n' +
      '❌ Digite NÃO para voltar'
    );
    
    estado.acao = 'confirmando_cancelamento';
    estado.agendamento = agendamento;
    
  } else if (texto === '4' || texto === '4️⃣') {
    const agendamento = await buscarAgendamentoPaciente(estado.paciente.id);
    
    if (!agendamento) {
      bot.sendMessage(chatId, '❌ Você não possui agendamento ativo.');
    } else {
      bot.sendMessage(chatId,
        '📋 Seu agendamento:\n' +
        `📅 ${formatarData(new Date(agendamento.horario))}\n` +
        `👨‍⚕️ ${estado.profissional.nome}\n` +
        `⏱️ Duração: ${agendamento.duracao_minutos} minutos`
      );
    }
    
  } else {
    bot.sendMessage(chatId,
      'Escolha uma opção:\n\n' +
      '1️⃣ Agendar consulta\n' +
      '2️⃣ Remarcar consulta\n' +
      '3️⃣ Cancelar consulta\n' +
      '4️⃣ Ver meu agendamento'
    );
  }
}

async function processarEscolhaHorario(chatId, texto, estado) {
  const escolha = parseInt(texto);
  
  if (isNaN(escolha) || escolha < 1 || escolha > estado.horarios.length) {
    bot.sendMessage(chatId, '❌ Opção inválida. Digite um número da lista:');
    return;
  }
  
  const horarioEscolhido = estado.horarios[escolha - 1];
  
  bot.sendMessage(chatId,
    '✅ Confirma o agendamento?\n' +
    `📅 ${formatarData(new Date(horarioEscolhido.horario))}\n` +
    `👨‍⚕️ ${estado.profissional.nome}\n\n` +
    '💬 Digite SIM para confirmar ou NÃO para cancelar'
  );
  
  estado.acao = 'confirmando_agendamento';
  estado.horario = horarioEscolhido;
}

async function processarConfirmacaoAgendamento(chatId, texto, estado) {
  if (texto.toUpperCase() === 'SIM') {
    await agendarHorario(estado.horario.id, estado.paciente.id);
    
    bot.sendMessage(chatId,
      '✅ Agendamento confirmado!\n\n' +
      `📅 ${formatarData(new Date(estado.horario.horario))}\n` +
      `👨‍⚕️ ${estado.profissional.nome}\n` +
      `⏱️ Duração: ${estado.horario.duracao_minutos} minutos\n\n` +
      '📲 Você receberá uma confirmação 24h antes.'
    );
    
    delete estado.acao;
    delete estado.horario;
    delete estado.horarios;
    
  } else {
    bot.sendMessage(chatId, '❌ Agendamento cancelado.');
    delete estado.acao;
    delete estado.horario;
    delete estado.horarios;
  }
}

async function processarConfirmacaoCancelamento(chatId, texto, estado) {
  if (texto.toUpperCase() === 'SIM') {
    await cancelarAgendamento(estado.agendamento.id);
    
    bot.sendMessage(chatId, '✅ Agendamento cancelado com sucesso!');
    delete estado.acao;
    delete estado.agendamento;
    
  } else {
    bot.sendMessage(chatId, '❌ Cancelamento não realizado.');
    delete estado.acao;
    delete estado.agendamento;
  }
}

function formatarData(data) {
  const dias = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  const meses = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  
  return `${dias[data.getDay()]}, ${data.getDate()} ${meses[data.getMonth()]} às ${data.getHours()}:${String(data.getMinutes()).padStart(2, '0')}`;
}

// Função para enviar reagendamento (chamada pelo bot profissional)
export async function enviarReagendamento(telegramId, pacienteNome, profissionalNome, horarioOriginal, alternativas) {
  let mensagem = `⚠️ Olá ${pacienteNome}!\n\n`;
  mensagem += `Precisamos remarcar sua consulta com ${profissionalNome}\n`;
  mensagem += `de ${formatarData(new Date(horarioOriginal))}.\n\n`;
  mensagem += '📅 Novos horários disponíveis:\n\n`;
  
  alternativas.forEach((alt, i) => {
    mensagem += `${i + 1}. ${formatarData(new Date(alt.horario))}\n`;
  });
  
  mensagem += '\n💬 Digite o número do horário desejado:';
  
  await bot.sendMessage(telegramId, mensagem);
  
  // Buscar estado do paciente
  const profissional = await buscarProfissionalPorCodigo(alternativas[0].profissional_id);
  const paciente = await buscarPacientePorTelegram(profissional.id, telegramId);
  
  estados[telegramId] = { 
    acao: 'agendando', 
    horarios: alternativas,
    profissional,
    paciente
  };
}

export { bot };
