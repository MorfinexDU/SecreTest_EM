-- MIGRAÇÃO: Suporte a Múltiplos Profissionais
-- Execute este SQL no Supabase SQL Editor

-- 1. Adicionar campos ao profissionais
ALTER TABLE profissionais 
ADD COLUMN IF NOT EXISTS codigo_unico TEXT UNIQUE,
ADD COLUMN IF NOT EXISTS telegram_id TEXT UNIQUE,
ADD COLUMN IF NOT EXISTS ativo BOOLEAN DEFAULT true;

-- 2. Criar tabela de pacientes
CREATE TABLE IF NOT EXISTS pacientes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profissional_id UUID REFERENCES profissionais(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  telefone TEXT,
  telegram_id TEXT NOT NULL,
  ativo BOOLEAN DEFAULT true,
  created_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(profissional_id, telegram_id)
);

-- 3. Adicionar referência de paciente nas agendas
ALTER TABLE agendas 
ADD COLUMN IF NOT EXISTS paciente_id UUID REFERENCES pacientes(id) ON DELETE SET NULL;

-- 4. Índices para performance
CREATE INDEX IF NOT EXISTS idx_profissionais_codigo ON profissionais(codigo_unico);
CREATE INDEX IF NOT EXISTS idx_profissionais_telegram ON profissionais(telegram_id);
CREATE INDEX IF NOT EXISTS idx_pacientes_profissional ON pacientes(profissional_id);
CREATE INDEX IF NOT EXISTS idx_pacientes_telegram ON pacientes(telegram_id);

-- 5. Atualizar profissional de exemplo
UPDATE profissionais 
SET codigo_unico = 'drmaria',
    telegram_id = NULL
WHERE id = '00000000-0000-0000-0000-000000000001';

-- 6. Função para gerar código único
CREATE OR REPLACE FUNCTION gerar_codigo_unico(nome_profissional TEXT)
RETURNS TEXT AS $$
DECLARE
  codigo TEXT;
  contador INT := 0;
BEGIN
  -- Remove acentos e espaços, converte para minúsculas
  codigo := lower(regexp_replace(unaccent(nome_profissional), '[^a-z0-9]', '', 'g'));
  codigo := substring(codigo, 1, 15);
  
  -- Verifica se já existe, adiciona número se necessário
  WHILE EXISTS (SELECT 1 FROM profissionais WHERE codigo_unico = codigo) LOOP
    contador := contador + 1;
    codigo := substring(codigo, 1, 13) || contador::TEXT;
  END LOOP;
  
  RETURN codigo;
END;
$$ LANGUAGE plpgsql;

-- 7. Função para criar horários para um profissional
CREATE OR REPLACE FUNCTION criar_horarios_profissional(
  p_profissional_id UUID,
  p_data_inicio DATE DEFAULT CURRENT_DATE,
  p_semanas INT DEFAULT 4,
  p_hora_inicio INT DEFAULT 8,
  p_hora_fim INT DEFAULT 18,
  p_duracao_minutos INT DEFAULT 50
)
RETURNS INT AS $$
DECLARE
  dia DATE;
  hora INT;
  horario_atual TIMESTAMP;
  contador INT := 0;
BEGIN
  FOR i IN 0..(p_semanas * 7 - 1) LOOP
    dia := p_data_inicio + i;
    
    -- Apenas dias úteis (1=segunda, 5=sexta)
    IF EXTRACT(DOW FROM dia) BETWEEN 1 AND 5 THEN
      FOR hora IN p_hora_inicio..(p_hora_fim - 1) LOOP
        horario_atual := dia + (hora || ' hours')::INTERVAL;
        
        INSERT INTO agendas (profissional_id, horario, duracao_minutos, status)
        VALUES (p_profissional_id, horario_atual, p_duracao_minutos, 'livre')
        ON CONFLICT DO NOTHING;
        
        contador := contador + 1;
      END LOOP;
    END IF;
  END LOOP;
  
  RETURN contador;
END;
$$ LANGUAGE plpgsql;

-- 8. Limpar dados antigos (opcional - comentar se quiser manter)
-- DELETE FROM agendas WHERE paciente_nome IS NOT NULL;

COMMIT;

-- Verificar migração
SELECT 'Migração concluída!' as status;
SELECT COUNT(*) as total_profissionais FROM profissionais;
SELECT COUNT(*) as total_agendas FROM agendas;
