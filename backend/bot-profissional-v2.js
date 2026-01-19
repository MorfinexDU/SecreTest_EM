import TelegramBot from 'node-telegram-bot-api';
import dotenv from 'dotenv';
import https from 'https';
import {
  buscarAgendaDia,
  bloquearPeriodo,
  buscarPacientesAfetados,
  calcularAlternativas,
  criarProfissional,
  buscarProfissionalPorTelegram
} from './db.js';
import { enviarReagendamento } from './bot-paciente-v2.js';
import { supabase } from './db.js';

// Ignorar erro de certificado SSL (apenas para desenvolvimento)
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

dotenv.config();

const bot = new TelegramBot(process.env.TELEGRAM_BOT_PROFISSIONAL, { 
  polling: true,
  request: {
    agentOptions: {
      rejectUnauthorized: false
    }
  }
});

const estados = {};

console.log('👨⚕️ Bot do Profissional (Multi-Profissional) iniciado!');

bot.onText(/\/start/, async (msg) => {
  const chatId = msg.chat.id;
  
  try {
    // Verificar se profissional já existe
    const profissional = await buscarProfissionalPorTelegram(chatId.toString());
    
    if (profissional) {
      // Profissional já cadastrado
      bot.sendMessage(chatId,
        `👨⚕️ Olá, ${profissional.nome}!\n\n` +
        `🔗 Seu link para pacientes:\n` +
        `t.me/${(await bot.getMe()).username}?start=${profissional.codigo_unico}\n\n` +
        `💬 Comandos disponíveis:\n\n` +
        `📅 "como está [dia]" - ver agenda\n` +
        `🚫 "bloquear [dia]" - bloquear dia inteiro\n` +
        `📊 "resumo semana" - visão geral\n` +
        `🔗 "meu link" - ver link novamente\n\n` +
        `Exemplos:\n` +
        `• como está quinta\n` +
        `• bloquear sexta\n` +
        `• resumo semana`
      );
    } else {
      // Novo profissional - iniciar cadastro
      bot.sendMessage(chatId,
        '👋 Bem-vindo!\n\n' +
        'Vamos criar sua conta.\n\n' +
        'Qual seu nome completo?'
      );
      estados[chatId] = { acao: 'cadastro_nome' };
    }
  } catch (error) {
    console.error('Erro:', error);
    bot.sendMessage(chatId,
      '👋 Bem-vindo!\n\n' +
      'Vamos criar sua conta.\n\n' +
      'Qual seu nome completo?'
    );
    estados[chatId] = { acao: 'cadastro_nome' };
  }
});

bot.on('message', async (msg) => {
  const chatId = msg.chat.id;
  const texto = msg.text?.toLowerCase() || '';
  
  if (texto === '/start') return;
  
  const estado = estados[chatId];
  
  try {
    // Fluxo de cadastro
    if (estado?.acao === 'cadastro_nome') {
      await processarCadastroNome(chatId, msg.text, estado);
      return;
    } else if (estado?.acao === 'cadastro_especialidade') {
      await processarCadastroEspecialidade(chatId, msg.text, estado);
      return;
    } else if (estado?.acao === 'cadastro_telefone') {
      await processarCadastroTelefone(chatId, msg.text, estado);
      return;
    }
    
    // Verificar se profissional está autenticado
    const profissional = await buscarProfissionalPorTelegram(chatId.toString());
    
    if (!profissional) {
      bot.sendMessage(chatId, '❌ Você precisa se cadastrar primeiro. Digite /start');
      return;
    }
    
    // Comandos do profissional
    if (texto.includes('como está') || texto.includes('como esta')) {
      await processarConsultaAgenda(chatId, texto, profissional);
    } else if (texto.includes('bloquear')) {
      await processarBloqueio(chatId, texto, profissional);
    } else if (texto.includes('resumo')) {
      await processarResumo(chatId, profissional);
    } else if (texto.includes('meu link')) {
      const botInfo = await bot.getMe();
      bot.sendMessage(chatId,
        `🔗 Seu link para pacientes:\n\n` +
        `t.me/${botInfo.username}?start=${profissional.codigo_unico}\n\n` +
        `📋 Compartilhe este link com seus pacientes para que eles possam agendar consultas.`
      );
    } else {
      bot.sendMessage(chatId,
        '❓ Não entendi. Tente:\n\n' +
        '• como está quinta\n' +
        '• bloquear sexta\n' +
        '• resumo semana\n' +
        '• meu link'
      );
    }
  } catch (error) {
    console.error('Erro:', error);
    bot.sendMessage(chatId, '❌ Ocorreu um erro. Tente novamente.');
  }
});

// Funções de cadastro
async function processarCadastroNome(chatId, texto, estado) {
  estado.nome = texto;
  estado.acao = 'cadastro_especialidade';
  
  bot.sendMessage(chatId, 'Qual sua especialidade?\n\nExemplo: Psicologia, Odontologia, Fisioterapia...');
}

async function processarCadastroEspecialidade(chatId, texto, estado) {
  estado.especialidade = texto;
  estado.acao = 'cadastro_telefone';
  
  bot.sendMessage(chatId, 'Qual seu telefone?\n\nExemplo: (11) 99999-9999');
}

async function processarCadastroTelefone(chatId, texto, estado) {
  const telefone = texto;
  
  // Criar profissional
  const profissional = await criarProfissional(
    estado.nome,
    estado.especialidade,
    telefone,
    chatId.toString()
  );
  
  // Criar horários iniciais (4 semanas)
  const { data, error } = await supabase
    .rpc('criar_horarios_profissional', {
      p_profissional_id: profissional.id,
      p_semanas: 4
    });
  
  const botInfo = await bot.getMe();
  
  bot.sendMessage(chatId,
    `✅ Conta criada com sucesso!\n\n` +
    `📋 Nome: ${profissional.nome}\n` +
    `🏥 Especialidade: ${profissional.especialidade}\n` +
    `📞 Telefone: ${profissional.telefone}\n\n` +
    `🔗 Seu link para pacientes:\n` +
    `t.me/${botInfo.username}?start=${profissional.codigo_unico}\n\n` +
    `📅 Horários criados: próximas 4 semanas (seg-sex, 8h-18h)\n\n` +
    `💬 Agora você pode usar comandos como:\n` +
    `• como está quinta\n` +
    `• bloquear sexta\n` +
    `• resumo semana`
  );
  
  delete estados[chatId];
}

// Funções de comandos
async function processarConsultaAgenda(chatId, texto, profissional) {
  const dia = extrairDia(texto);
  
  if (!dia) {
    bot.sendMessage(chatId, '❌ Não entendi o dia. Use: segunda, terça, quarta, quinta, sexta, sábado');
    return;
  }
  
  const agendas = await buscarAgendaDia(profissional.id, dia);
  
  if (agendas.length === 0) {
    bot.sendMessage(chatId, `📅 ${formatarDiaSemana(dia)}: sem agendamentos configurados`);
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
      const nomePaciente = a.pacientes?.nome || 'Paciente';
      mensagem += `🟢 ${horaStr} - ${nomePaciente}\n`;
      ocupados++;
    } else if (a.status === 'bloqueado') {
      mensagem += `🔴 ${horaStr} - Bloqueado\n`;
      bloqueados++;
    }
  });
  
  mensagem += `\n📊 Total: ${ocupados} ocupados, ${livres} livres, ${bloqueados} bloqueados`;
  
  bot.sendMessage(chatId, mensagem);
}

async function processarBloqueio(chatId, texto, profissional) {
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
    
    const resposta = msgConfirm.text?.toUpperCase();
    
    if (resposta === 'SIM') {
      await executarBloqueio(chatId, dia, profissional);
    } else {
      bot.sendMessage(chatId, '❌ Bloqueio cancelado.');
    }
    
    bot.removeListener('message', listener);
  };
  
  bot.on('message', listener);
}

async function executarBloqueio(chatId, dia, profissional) {
  const inicioDia = new Date(dia);
  inicioDia.setHours(0, 0, 0, 0);
  
  const fimDia = new Date(dia);
  fimDia.setHours(23, 59, 59, 999);
  
  // Buscar pacientes afetados ANTES de bloquear
  const { data: agendamentos } = await supabase
    .from('agendas')
    .select('*, pacientes(nome, telegram_id)')
    .eq('profissional_id', profissional.id)
    .eq('status', 'confirmado')
    .gte('horario', inicioDia.toISOString())
    .lte('horario', fimDia.toISOString())
    .not('paciente_id', 'is', null);
  
  // Bloquear período
  await bloquearPeriodo(profissional.id, inicioDia, fimDia);
  
  bot.sendMessage(chatId,
    `✅ ${formatarDiaSemana(dia)} bloqueado!\n\n` +
    `📋 ${agendamentos?.length || 0} paciente(s) afetado(s)`
  );
  
  // REAGENDAMENTO EM MASSA INTELIGENTE
  if (agendamentos && agendamentos.length > 0) {
    bot.sendMessage(chatId, '🤖 Iniciando reagendamento automático...');
    
    for (const agendamento of agendamentos) {
      try {
        // Calcular 3 melhores alternativas
        const alternativas = await calcularAlternativas(
          profissional.id,
          agendamento,
          3
        );
        
        if (alternativas.length === 0) {
          bot.sendMessage(chatId,
            `⚠️ ${agendamento.pacientes.nome}: sem horários alternativos disponíveis`
          );
          continue;
        }
        
        // Enviar mensagem para o paciente
        await enviarReagendamento(
          agendamento.pacientes.telegram_id,
          agendamento.pacientes.nome,
          profissional.nome,
          agendamento.horario,
          alternativas
        );
        
        bot.sendMessage(chatId,
          `✅ ${agendamento.pacientes.nome}: mensagem enviada com ${alternativas.length} opções`
        );
        
        // Delay para não sobrecarregar
        await new Promise(resolve => setTimeout(resolve, 1000));
        
      } catch (error) {
        console.error(`Erro ao reagendar ${agendamento.pacientes?.nome}:`, error);
        bot.sendMessage(chatId,
          `❌ ${agendamento.pacientes?.nome || 'Paciente'}: erro ao enviar mensagem`
        );
      }
    }
    
    bot.sendMessage(chatId, '✅ Reagendamento em massa concluído!');
  }
}

async function processarResumo(chatId, profissional) {
  const hoje = new Date();
  let mensagem = '📊 RESUMO DA SEMANA\n\n';
  
  for (let i = 0; i < 7; i++) {
    const dia = new Date(hoje);
    dia.setDate(hoje.getDate() + i);
    
    const agendas = await buscarAgendaDia(profissional.id, dia);
    
    const ocupados = agendas.filter(a => a.status === 'confirmado').length;
    const livres = agendas.filter(a => a.status === 'livre').length;
    const bloqueados = agendas.filter(a => a.status === 'bloqueado').length;
    
    const diaNome = formatarDiaSemana(dia).split(',')[0];
    
    if (bloqueados === agendas.length && agendas.length > 0) {
      mensagem += `🔴 ${diaNome}: BLOQUEADO\n`;
    } else if (agendas.length === 0) {
      mensagem += `⚪ ${diaNome}: sem horários\n`;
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
