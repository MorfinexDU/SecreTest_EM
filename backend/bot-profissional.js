import TelegramBot from 'node-telegram-bot-api';
import dotenv from 'dotenv';
import https from 'https';

// Ignorar erro de certificado SSL (apenas para desenvolvimento)
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

dotenv.config();
import {
  buscarAgendaDia,
  bloquearPeriodo,
  buscarPacientesAfetados,
  calcularAlternativas,
  agendarHorario
} from './db.js';
import { enviarReagendamento } from './bot-paciente.js';

const bot = new TelegramBot(process.env.TELEGRAM_BOT_PROFISSIONAL, { 
  polling: true,
  request: {
    agentOptions: {
      rejectUnauthorized: false
    }
  }
});

const PROFISSIONAL_ID = '00000000-0000-0000-0000-000000000001'; // Fixo para MVP

console.log('👨‍⚕️ Bot do Profissional iniciado!');

bot.onText(/\/start/, (msg) => {
  const chatId = msg.chat.id;
  bot.sendMessage(chatId,
    '👨‍⚕️ Olá, Doutor(a)!\n\n' +
    '💬 Comandos disponíveis:\n\n' +
    '📅 "como está [dia]" - ver agenda\n' +
    '🚫 "bloquear [dia]" - bloquear dia inteiro\n' +
    '📊 "resumo semana" - visão geral\n\n' +
    'Exemplos:\n' +
    '• como está quinta\n' +
    '• bloquear sexta\n' +
    '• resumo semana'
  );
});

bot.on('message', async (msg) => {
  const chatId = msg.chat.id;
  const texto = msg.text.toLowerCase();
  
  if (texto === '/start') return;
  
  try {
    // Consultar agenda
    if (texto.includes('como está') || texto.includes('como esta')) {
      await processarConsultaAgenda(chatId, texto);
    }
    // Bloquear dia
    else if (texto.includes('bloquear')) {
      await processarBloqueio(chatId, texto);
    }
    // Resumo da semana
    else if (texto.includes('resumo')) {
      await processarResumo(chatId);
    }
    else {
      bot.sendMessage(chatId,
        '❓ Não entendi. Tente:\n\n' +
        '• como está quinta\n' +
        '• bloquear sexta\n' +
        '• resumo semana'
      );
    }
  } catch (error) {
    console.error('Erro:', error);
    bot.sendMessage(chatId, '❌ Ocorreu um erro. Tente novamente.');
  }
});

async function processarConsultaAgenda(chatId, texto) {
  const dia = extrairDia(texto);
  
  if (!dia) {
    bot.sendMessage(chatId, '❌ Não entendi o dia. Use: segunda, terça, quarta, quinta, sexta, sábado');
    return;
  }
  
  const agendas = await buscarAgendaDia(PROFISSIONAL_ID, dia);
  
  if (agendas.length === 0) {
    bot.sendMessage(chatId, `📅 ${formatarDiaSemana(dia)}: sem agendamentos`);
    return;
  }
  
  let mensagem = `📅 ${formatarDiaSemana(dia)}:\n\n`;
  
  let livres = 0;
  let ocupados = 0;
  let bloqueados = 0;
  
  agendas.forEach(a => {
    const hora = new Date(a.horario);
    const horaStr = `${hora.getHours()}:${String(hora.getMinutes()).padStart(2, '0')}`;
    
    if (a.status === 'livre') {
      mensagem += `⚪ ${horaStr} - Livre\n`;
      livres++;
    } else if (a.status === 'confirmado') {
      mensagem += `🟢 ${horaStr} - ${a.paciente_nome}\n`;
      ocupados++;
    } else if (a.status === 'bloqueado') {
      mensagem += `🔴 ${horaStr} - Bloqueado\n`;
      bloqueados++;
    }
  });
  
  mensagem += `\n📊 Total: ${ocupados} ocupados, ${livres} livres, ${bloqueados} bloqueados`;
  
  bot.sendMessage(chatId, mensagem);
}

async function processarBloqueio(chatId, texto) {
  const dia = extrairDia(texto);
  
  if (!dia) {
    bot.sendMessage(chatId, '❌ Não entendi o dia. Use: segunda, terça, quarta, quinta, sexta, sábado');
    return;
  }
  
  // Confirmar bloqueio
  bot.sendMessage(chatId,
    `⚠️ Confirma bloqueio de ${formatarDiaSemana(dia)}?\n\n` +
    '✅ Digite SIM para confirmar\n' +
    '❌ Digite NÃO para cancelar'
  );
  
  // Aguardar confirmação
  const listener = async (msgConfirm) => {
    if (msgConfirm.chat.id !== chatId) return;
    
    const resposta = msgConfirm.text.toUpperCase();
    
    if (resposta === 'SIM') {
      await executarBloqueio(chatId, dia);
    } else {
      bot.sendMessage(chatId, '❌ Bloqueio cancelado.');
    }
    
    bot.removeListener('message', listener);
  };
  
  bot.on('message', listener);
}

async function executarBloqueio(chatId, dia) {
  const inicioDia = new Date(dia);
  inicioDia.setHours(0, 0, 0, 0);
  
  const fimDia = new Date(dia);
  fimDia.setHours(23, 59, 59, 999);
  
  // Buscar pacientes afetados ANTES de bloquear
  const pacientesAfetados = await buscarPacientesAfetados(
    PROFISSIONAL_ID,
    inicioDia,
    fimDia
  );
  
  // Bloquear período
  await bloquearPeriodo(PROFISSIONAL_ID, inicioDia, fimDia);
  
  bot.sendMessage(chatId,
    `✅ ${formatarDiaSemana(dia)} bloqueado!\n\n` +
    `📋 ${pacientesAfetados.length} paciente(s) afetado(s)`
  );
  
  // REAGENDAMENTO EM MASSA INTELIGENTE
  if (pacientesAfetados.length > 0) {
    bot.sendMessage(chatId, '🤖 Iniciando reagendamento automático...');
    
    for (const paciente of pacientesAfetados) {
      try {
        // Calcular 3 melhores alternativas
        const alternativas = await calcularAlternativas(
          PROFISSIONAL_ID,
          paciente,
          3
        );
        
        if (alternativas.length === 0) {
          bot.sendMessage(chatId,
            `⚠️ ${paciente.paciente_nome}: sem horários alternativos disponíveis`
          );
          continue;
        }
        
        // Enviar mensagem para o paciente via bot de pacientes
        await enviarReagendamento(
          paciente.paciente_telegram,
          paciente.paciente_nome,
          paciente.horario,
          alternativas
        );
        
        bot.sendMessage(chatId,
          `✅ ${paciente.paciente_nome}: mensagem enviada com ${alternativas.length} opções`
        );
        
        // Delay para não sobrecarregar
        await new Promise(resolve => setTimeout(resolve, 1000));
        
      } catch (error) {
        console.error(`Erro ao reagendar ${paciente.paciente_nome}:`, error);
        bot.sendMessage(chatId,
          `❌ ${paciente.paciente_nome}: erro ao enviar mensagem`
        );
      }
    }
    
    bot.sendMessage(chatId, '✅ Reagendamento em massa concluído!');
  }
}

async function processarResumo(chatId) {
  const hoje = new Date();
  let mensagem = '📊 RESUMO DA SEMANA\n\n';
  
  for (let i = 0; i < 7; i++) {
    const dia = new Date(hoje);
    dia.setDate(hoje.getDate() + i);
    
    const agendas = await buscarAgendaDia(PROFISSIONAL_ID, dia);
    
    const ocupados = agendas.filter(a => a.status === 'confirmado').length;
    const livres = agendas.filter(a => a.status === 'livre').length;
    const bloqueados = agendas.filter(a => a.status === 'bloqueado').length;
    
    const diaNome = formatarDiaSemana(dia).split(',')[0];
    
    if (bloqueados === agendas.length) {
      mensagem += `🔴 ${diaNome}: BLOQUEADO\n`;
    } else {
      mensagem += `${ocupados > 0 ? '🟢' : '⚪'} ${diaNome}: ${ocupados} ocupados, ${livres} livres\n`;
    }
  }
  
  bot.sendMessage(chatId, mensagem);
}

// Funções auxiliares

function extrairDia(texto) {
  const hoje = new Date();
  const diasSemana = {
    'segunda': 1, 'seg': 1,
    'terça': 2, 'terca': 2, 'ter': 2,
    'quarta': 3, 'qua': 3,
    'quinta': 4, 'qui': 4,
    'sexta': 5, 'sex': 5,
    'sábado': 6, 'sabado': 6, 'sab': 6,
    'domingo': 0, 'dom': 0
  };
  
  for (const [nome, numero] of Object.entries(diasSemana)) {
    if (texto.includes(nome)) {
      const diaAtual = hoje.getDay();
      let diasAte = numero - diaAtual;
      
      if (diasAte <= 0) diasAte += 7;
      
      const data = new Date(hoje);
      data.setDate(hoje.getDate() + diasAte);
      
      return data;
    }
  }
  
  return null;
}

function formatarDiaSemana(data) {
  const dias = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
  const meses = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  
  return `${dias[data.getDay()]}, ${data.getDate()} ${meses[data.getMonth()]}`;
}

export { bot };
