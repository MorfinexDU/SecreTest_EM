import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { supabase } from './db.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// Endpoint de saúde
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Buscar agenda do profissional
app.get('/api/agenda/:profissionalId', async (req, res) => {
  try {
    const { profissionalId } = req.params;
    const { dataInicio, dataFim } = req.query;
    
    let query = supabase
      .from('agendas')
      .select('*')
      .eq('profissional_id', profissionalId)
      .order('horario');
    
    if (dataInicio) {
      query = query.gte('horario', dataInicio);
    }
    
    if (dataFim) {
      query = query.lte('horario', dataFim);
    }
    
    const { data, error } = await query;
    
    if (error) throw error;
    
    res.json(data);
  } catch (error) {
    console.error('Erro ao buscar agenda:', error);
    res.status(500).json({ erro: error.message });
  }
});

// Estatísticas
app.get('/api/stats/:profissionalId', async (req, res) => {
  try {
    const { profissionalId } = req.params;
    
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);
    
    const { data: agendas, error } = await supabase
      .from('agendas')
      .select('*')
      .eq('profissional_id', profissionalId)
      .gte('horario', hoje.toISOString());
    
    if (error) throw error;
    
    const stats = {
      total: agendas.length,
      confirmados: agendas.filter(a => a.status === 'confirmado').length,
      livres: agendas.filter(a => a.status === 'livre').length,
      bloqueados: agendas.filter(a => a.status === 'bloqueado').length,
      taxaOcupacao: 0
    };
    
    const disponiveis = stats.total - stats.bloqueados;
    if (disponiveis > 0) {
      stats.taxaOcupacao = Math.round((stats.confirmados / disponiveis) * 100);
    }
    
    res.json(stats);
  } catch (error) {
    console.error('Erro ao buscar estatísticas:', error);
    res.status(500).json({ erro: error.message });
  }
});

app.listen(PORT, () => {
  console.log(`🚀 Servidor rodando na porta ${PORT}`);
});
