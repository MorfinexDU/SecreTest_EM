-- Execute este SQL no painel do Supabase (SQL Editor)

-- Tabela de profissionais
CREATE TABLE IF NOT EXISTS profissionais (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome TEXT NOT NULL,
  telefone TEXT,
  telegram_id TEXT,
  especialidade TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Tabela de agendas
CREATE TABLE IF NOT EXISTS agendas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profissional_id UUID REFERENCES profissionais(id) ON DELETE CASCADE,
  horario TIMESTAMP NOT NULL,
  duracao_minutos INT DEFAULT 50,
  paciente_nome TEXT,
  paciente_telegram TEXT,
  status TEXT DEFAULT 'livre' CHECK (status IN ('livre', 'confirmado', 'cancelado', 'bloqueado')),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Índices para performance
CREATE INDEX IF NOT EXISTS idx_agendas_profissional ON agendas(profissional_id);
CREATE INDEX IF NOT EXISTS idx_agendas_horario ON agendas(horario);
CREATE INDEX IF NOT EXISTS idx_agendas_status ON agendas(status);
CREATE INDEX IF NOT EXISTS idx_agendas_paciente_telegram ON agendas(paciente_telegram);

-- Inserir profissional de exemplo (MVP)
INSERT INTO profissionais (id, nome, especialidade)
VALUES ('00000000-0000-0000-0000-000000000001', 'Dra. Maria Silva', 'Psicologia')
ON CONFLICT (id) DO NOTHING;

-- Função para gerar horários automaticamente
-- Gera horários de segunda a sexta, das 8h às 18h, com intervalos de 50 minutos
CREATE OR REPLACE FUNCTION gerar_horarios_semana(
  p_profissional_id UUID,
  p_data_inicio DATE,
  p_semanas INT DEFAULT 4
)
RETURNS void AS $$
DECLARE
  dia DATE;
  hora INT;
  minuto INT;
  horario_atual TIMESTAMP;
BEGIN
  -- Loop por cada dia
  FOR i IN 0..(p_semanas * 7 - 1) LOOP
    dia := p_data_inicio + i;
    
    -- Apenas dias úteis (1=segunda, 5=sexta)
    IF EXTRACT(DOW FROM dia) BETWEEN 1 AND 5 THEN
      -- Loop por cada hora (8h às 18h)
      FOR hora IN 8..17 LOOP
        horario_atual := dia + (hora || ' hours')::INTERVAL;
        
        -- Inserir horário se não existir
        INSERT INTO agendas (profissional_id, horario, duracao_minutos, status)
        VALUES (p_profissional_id, horario_atual, 50, 'livre')
        ON CONFLICT DO NOTHING;
      END LOOP;
    END IF;
  END LOOP;
END;
$$ LANGUAGE plpgsql;

-- Gerar horários para as próximas 4 semanas
SELECT gerar_horarios_semana(
  '00000000-0000-0000-0000-000000000001'::UUID,
  CURRENT_DATE,
  4
);

-- Trigger para atualizar updated_at automaticamente
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_agendas_updated_at
BEFORE UPDATE ON agendas
FOR EACH ROW
EXECUTE FUNCTION update_updated_at();
