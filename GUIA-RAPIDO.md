# 🚀 GUIA RÁPIDO - TESTE EM 5 MINUTOS

## Setup Rápido

### 1. Criar Bots (2 min)
Telegram → @BotFather
```
/newbot
```
Criar 2 bots e copiar tokens

### 2. Criar Banco (2 min)
supabase.com → Novo projeto → SQL Editor → Colar database.sql

### 3. Configurar (1 min)
```bash
cd backend
npm install
cp .env.example .env
# Editar .env com tokens e URL do Supabase
npm run dev
```

## Comandos de Teste

### Bot Paciente
```
/start
1                    # Agendar
2                    # Escolher horário
SIM                  # Confirmar
```

### Bot Profissional
```
/start
como está quinta     # Ver agenda
bloquear quinta      # Bloquear dia
SIM                  # Confirmar (dispara reagendamento em massa!)
resumo semana        # Visão geral
```

## Fluxo Completo de Teste

1. **Criar 3 agendamentos para quinta:**
   - Bot paciente → agendar → quinta 8h
   - Bot paciente → agendar → quinta 9h
   - Bot paciente → agendar → quinta 10h

2. **Bloquear quinta (profissional):**
   - Bot profissional → "bloquear quinta" → SIM

3. **Observar reagendamento automático:**
   - Sistema envia mensagem para os 3 pacientes
   - Cada um recebe 3 opções de novos horários
   - Pacientes escolhem e agenda atualiza automaticamente

## Comandos Úteis

```bash
# Ver logs
npm run dev

# Rodar só um bot
npm run bot-paciente
npm run bot-profissional

# API REST (opcional)
npm start
```

## Validação de Sucesso

✅ Paciente consegue agendar sem ajuda
✅ Profissional consulta agenda com linguagem natural
✅ Reagendamento em massa funciona automaticamente
✅ Não há double booking
✅ Mensagens são claras e objetivas

## Próximo Passo

Se funcionou: migrar para WhatsApp Business API
Se não: abrir issue ou ajustar configuração
