import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

dotenv.config();

console.log('🔍 Testando conexão com Supabase...\n');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_KEY
);

async function testar() {
  try {
    // Testar conexão
    console.log('📡 URL:', process.env.SUPABASE_URL);
    console.log('🔑 Key:', process.env.SUPABASE_KEY?.substring(0, 20) + '...\n');
    
    // Buscar profissionais
    console.log('1️⃣ Buscando profissionais...');
    const { data: profissionais, error: erroProfissionais } = await supabase
      .from('profissionais')
      .select('*');
    
    if (erroProfissionais) {
      console.error('❌ Erro ao buscar profissionais:', erroProfissionais.message);
      return;
    }
    
    console.log('✅ Profissionais encontrados:', profissionais.length);
    profissionais.forEach(p => {
      console.log(`   - ${p.nome} (${p.especialidade})`);
    });
    
    // Buscar agendas
    console.log('\n2️⃣ Buscando agendas...');
    const { data: agendas, error: erroAgendas } = await supabase
      .from('agendas')
      .select('*')
      .limit(5);
    
    if (erroAgendas) {
      console.error('❌ Erro ao buscar agendas:', erroAgendas.message);
      return;
    }
    
    console.log('✅ Agendas encontradas:', agendas.length);
    agendas.forEach(a => {
      const data = new Date(a.horario);
      console.log(`   - ${data.toLocaleString('pt-BR')} - ${a.status}`);
    });
    
    console.log('\n✅ Conexão com Supabase OK!');
    console.log('🚀 Pode rodar os bots agora: npm run dev');
    
  } catch (error) {
    console.error('❌ Erro:', error.message);
  }
}

testar();
