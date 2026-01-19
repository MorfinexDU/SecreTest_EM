import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

dotenv.config();

export const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_KEY
);

// Funções auxiliares do banco

export async function buscarHorariosLivres(profissionalId, limite = 20) {
  const { data, error } = await supabase
    .from('agendas')
    .select('*')
    .eq('profissional_id', profissionalId)
    .eq('status', 'livre')
    .gte('horario', new Date().toISOString())
    .order('horario')
    .limit(limite);
  
  if (error) throw error;
  return data;
}

// Criar ou buscar paciente
export async function criarOuBuscarPaciente(profissionalId, nome, telefone, telegramId) {
  // Tentar buscar existente
  const { data: existente } = await supabase
    .from('pacientes')
    .select('*')
    .eq('profissional_id', profissionalId)
    .eq('telegram_id', telegramId)
    .single();
  
  if (existente) return existente;
  
  // Criar novo
  const { data, error } = await supabase
    .from('pacientes')
    .insert({
      profissional_id: profissionalId,
      nome,
      telefone,
      telegram_id: telegramId
    })
    .select()
    .single();
  
  if (error) throw error;
  return data;
}

export async function agendarHorario(horarioId, pacienteId) {
  const { data, error } = await supabase
    .from('agendas')
    .update({ 
      paciente_id: pacienteId,
      status: 'confirmado'
    })
    .eq('id', horarioId)
    .eq('status', 'livre')
    .select();
  
  if (error || !data || data.length === 0) {
    throw new Error('Horário não disponível');
  }
  
  return data[0];
}

export async function buscarAgendamentoPaciente(pacienteId) {
  const { data, error } = await supabase
    .from('agendas')
    .select('*, pacientes(*)')
    .eq('paciente_id', pacienteId)
    .eq('status', 'confirmado')
    .gte('horario', new Date().toISOString())
    .order('horario')
    .limit(1);
  
  if (error) throw error;
  return data[0];
}

export async function cancelarAgendamento(agendamentoId) {
  const { data, error } = await supabase
    .from('agendas')
    .update({ 
      paciente_id: null,
      status: 'livre'
    })
    .eq('id', agendamentoId)
    .select();
  
  if (error) throw error;
  return data[0];
}

export async function buscarAgendaDia(profissionalId, data) {
  const inicioDia = new Date(data);
  inicioDia.setHours(0, 0, 0, 0);
  
  const fimDia = new Date(data);
  fimDia.setHours(23, 59, 59, 999);
  
  const { data: agendas, error } = await supabase
    .from('agendas')
    .select('*, pacientes(nome, telefone)')
    .eq('profissional_id', profissionalId)
    .gte('horario', inicioDia.toISOString())
    .lte('horario', fimDia.toISOString())
    .order('horario');
  
  if (error) throw error;
  return agendas;
}

export async function bloquearPeriodo(profissionalId, dataInicio, dataFim) {
  const { data, error } = await supabase
    .from('agendas')
    .update({ status: 'bloqueado' })
    .eq('profissional_id', profissionalId)
    .gte('horario', dataInicio.toISOString())
    .lte('horario', dataFim.toISOString())
    .select();
  
  if (error) throw error;
  return data;
}

export async function buscarPacientesAfetados(profissionalId, dataInicio, dataFim) {
  const { data, error } = await supabase
    .from('agendas')
    .select('*, pacientes(nome, telegram_id)')
    .eq('profissional_id', profissionalId)
    .eq('status', 'bloqueado')
    .gte('horario', dataInicio.toISOString())
    .lte('horario', dataFim.toISOString())
    .not('paciente_id', 'is', null);
  
  if (error) throw error;
  return data;
}

export async function calcularAlternativas(profissionalId, agendamentoOriginal, limite = 3) {
  const dataOriginal = new Date(agendamentoOriginal.horario);
  const diaSemanaOriginal = dataOriginal.getDay();
  const horaOriginal = dataOriginal.getHours();
  
  const { data: livres, error } = await supabase
    .from('agendas')
    .select('*')
    .eq('profissional_id', profissionalId)
    .eq('status', 'livre')
    .gte('horario', new Date().toISOString())
    .order('horario')
    .limit(50);
  
  if (error) throw error;
  
  // Scoring simples: prioriza mesmo dia da semana e horário similar
  const comScore = livres.map(slot => {
    const dataSlot = new Date(slot.horario);
    let score = 0;
    
    if (dataSlot.getDay() === diaSemanaOriginal) score += 10;
    if (Math.abs(dataSlot.getHours() - horaOriginal) <= 1) score += 5;
    if (dataSlot < new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)) score += 3;
    
    return { ...slot, score };
  });
  
  return comScore
    .sort((a, b) => b.score - a.score)
    .slice(0, limite);
}

// Funções para profissionais
export async function criarProfissional(nome, especialidade, telefone, telegramId) {
  // Gerar código único
  const { data: codigoData } = await supabase
    .rpc('gerar_codigo_unico', { nome_profissional: nome });
  
  const codigo = codigoData || nome.toLowerCase().replace(/[^a-z0-9]/g, '').substring(0, 15);
  
  const { data, error } = await supabase
    .from('profissionais')
    .insert({
      nome,
      especialidade,
      telefone,
      telegram_id: telegramId,
      codigo_unico: codigo
    })
    .select()
    .single();
  
  if (error) throw error;
  return data;
}

export async function buscarProfissionalPorTelegram(telegramId) {
  const { data, error } = await supabase
    .from('profissionais')
    .select('*')
    .eq('telegram_id', telegramId)
    .eq('ativo', true)
    .single();
  
  if (error) throw error;
  return data;
}

export async function buscarProfissionalPorCodigo(codigo) {
  const { data, error } = await supabase
    .from('profissionais')
    .select('*')
    .eq('codigo_unico', codigo)
    .eq('ativo', true)
    .single();
  
  if (error) throw error;
  return data;
}

export async function buscarPacientePorTelegram(profissionalId, telegramId) {
  const { data, error } = await supabase
    .from('pacientes')
    .select('*')
    .eq('profissional_id', profissionalId)
    .eq('telegram_id', telegramId)
    .single();
  
  if (error && error.code !== 'PGRST116') throw error;
  return data;
}
