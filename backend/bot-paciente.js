import TelegramBot from 'node-telegram-bot-api';
import dotenv from 'dotenv';
import https from 'https';

// Ignorar erro de certificado SSL (apenas para desenvolvimento)
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

dotenv.config();
import {
  buscarHorariosLivres,
  agendarHorario,
  buscarAgendamentoPaciente,
  cancelarAgendamento
} from './db.js';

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

const PROFISSIONAL_ID = '00000000-0000-0000-0000-000000000001'; // Fixo para MVP

console.log('🤖 Bot de Pacientes iniciado!');

// Comando /start
bot.onText(/\/start/, (msg) => {
  const chatId = msg.chat.id;
  mostrarMenuPrincipal(chatId);
});

// Processar mensagens
bot.on('message', async (msg) => {
  const chatId = msg.chat.id;
  const texto = msg.text;
  
  if (texto === '/start') return;
  
  const estado = estados[chatId];
  
  try {
    if (!estado) {
      await processarMenuPrincipal(chatId, texto);
    } else if (estado.acao === 'agendando') {
      await processarEscolhaHorario(chatId, texto, estado);
    } else if (estado.acao === 'confirmando_agendamento') {
      await processarConfirmacaoAgendamento(chatId, texto, estado);
    } else if (estado.acao === 'confirmando_cancelamento') {
      await processarConfirmacaoCancelamento(chatId, texto, estado);
    }
  } catch (error) {
    console.error('Erro:', error);
    bot.sendMessage(chatId, '❌ Ocorreu um erro. Tente novamente ou digite /start');
    delete estados[chatId];
  }
});

function mostrarMenuPrincipal(chatId) {
  bot.sendMessage(chatId,
    '👋 Olá! Sou a assistente virtual.\n\n' +
    'Escolha uma opção:\n\n' +
    '1️⃣ Agendar consulta\n' +
    '2️⃣ Remarcar consulta\n' +
    '3️⃣ Cancelar consulta\n' +
    '4️⃣ Ver meu agendamento'
  );
}

async function processarMenuPrincipal(chatId, texto) {
  if (texto === '1' || texto === '1️⃣') {
    const horarios = await buscarHorariosLivres(PROFISSIONAL_ID, 10);
    
    if (horarios.length === 0) {
      bot.sendMessage(chatId, '😔 Não há horários disponíveis no momento.');
      return;
    }
    
    let mensagem = '📅 Horários disponíveis:\n\n';
    horarios.forEach((h, i) => {
      const data = new Date(h.horario);
      mensagem += `${i + 1}. ${formatarData(data)}\n`;
    });
    mensagem += '\n💬 Digite o número do horário desejado:';
    
    bot.sendMessage(chatId, mensagem);
    estados[chatId] = { acao: 'agendando', horarios };
    
  } else if (texto === '2' || texto === '2️⃣') {
    const agendamento = await buscarAgendamentoPaciente(chatId.toString());
    
    if (!agendamento) {
      bot.sendMessage(chatId, '❌ Você não possui agendamento ativo.');
      return;
    }
    
    bot.sendMessage(chatId,
      '📋 Seu agendamento atual:\n' +
      `📅 ${formatarData(new Date(agendamento.horario))}\n\n` +
      '⚠️ Para remarcar, primeiro cancele e depois agende novamente.\n' +
      'Digite 3 para cancelar.'
    );
    
  } else if (texto === '3' || texto === '3️⃣') {
    const agendamento = await buscarAgendamentoPaciente(chatId.toString());
    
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
    
    estados[chatId] = { acao: 'confirmando_cancelamento', agendamento };
    
  } else if (texto === '4' || texto === '4️⃣') {
    const agendamento = await buscarAgendamentoPaciente(chatId.toString());
    
    if (!agendamento) {
      bot.sendMessage(chatId, '❌ Você não possui agendamento ativo.');
    } else {
      bot.sendMessage(chatId,
        '📋 Seu agendamento:\n' +
        `📅 ${formatarData(new Date(agendamento.horario))}\n` +
        `⏱️ Duração: ${agendamento.duracao_minutos} minutos`
      );
    }
    
  } else {
    mostrarMenuPrincipal(chatId);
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
    `📅 ${formatarData(new Date(horarioEscolhido.horario))}\n\n` +
    '💬 Digite SIM para confirmar ou NÃO para cancelar'
  );
  
  estados[chatId] = { 
    acao: 'confirmando_agendamento', 
    horario: horarioEscolhido 
  };
}

async function processarConfirmacaoAgendamento(chatId, texto, estado) {
  if (texto.toUpperCase() === 'SIM') {
    const nome = 'Paciente'; // Em produção, pedir nome
    
    await agendarHorario(
      estado.horario.id,
      nome,
      chatId.toString()
    );
    
    bot.sendMessage(chatId,
      '✅ Agendamento confirmado!\n\n' +
      `📅 ${formatarData(new Date(estado.horario.horario))}\n` +
      `⏱️ Duração: ${estado.horario.duracao_minutos} minutos\n\n` +
      '📲 Você receberá uma confirmação 24h antes.'
    );
    
    delete estados[chatId];
    
  } else {
    bot.sendMessage(chatId, '❌ Agendamento cancelado.');
    delete estados[chatId];
    mostrarMenuPrincipal(chatId);
  }
}

async function processarConfirmacaoCancelamento(chatId, texto, estado) {
  if (texto.toUpperCase() === 'SIM') {
    await cancelarAgendamento(estado.agendamento.id);
    
    bot.sendMessage(chatId, '✅ Agendamento cancelado com sucesso!');
    delete estados[chatId];
    
  } else {
    bot.sendMessage(chatId, '❌ Cancelamento não realizado.');
    delete estados[chatId];
    mostrarMenuPrincipal(chatId);
  }
}

function formatarData(data) {
  const dias = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  const meses = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  
  return `${dias[data.getDay()]}, ${data.getDate()} ${meses[data.getMonth()]} às ${data.getHours()}:${String(data.getMinutes()).padStart(2, '0')}`;
}

// Função para enviar mensagem de reagendamento (chamada pelo bot profissional)
export async function enviarReagendamento(chatId, pacienteNome, horarioOriginal, alternativas) {
  let mensagem = `⚠️ Olá ${pacienteNome}!\n\n`;
  mensagem += `Precisamos remarcar sua consulta de ${formatarData(new Date(horarioOriginal))}.\n\n`;
  mensagem += '📅 Novos horários disponíveis:\n\n';
  
  alternativas.forEach((alt, i) => {
    mensagem += `${i + 1}. ${formatarData(new Date(alt.horario))}\n`;
  });
  
  mensagem += '\n💬 Digite o número do horário desejado:';
  
  await bot.sendMessage(chatId, mensagem);
  
  estados[chatId] = { 
    acao: 'agendando', 
    horarios: alternativas 
  };
}

export { bot };
