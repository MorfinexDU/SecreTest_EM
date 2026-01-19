# 🤖 Secretária Virtual - MVP

Sistema de agendamento inteligente via Telegram para profissionais individuais (psicólogos, dentistas, médicos, etc).

## 🎯 Funcionalidades

### Para Pacientes (via Telegram)
- ✅ Agendar consultas
- ✅ Remarcar consultas
- ✅ Cancelar consultas
- ✅ Ver agendamento atual

### Para Profissionais (via Telegram)
- ✅ Consultar agenda ("como está quinta?")
- ✅ Bloquear dias ("bloquear sexta")
- ✅ Resumo da semana
- ✅ **Reagendamento em massa inteligente** (automático ao bloquear)

## 🚀 Setup (15 minutos)

### 1. Criar Bots no Telegram

1. Abra o Telegram e busque por `@BotFather`
2. Crie o bot para pacientes:
   ```
   /newbot
   Nome: Secretária Virtual Pacientes
   Username: seu_bot_pacientes_bot
   ```
   Copie o TOKEN gerado

3. Crie o bot para profissional:
   ```
   /newbot
   Nome: Secretária Virtual Profissional
   Username: seu_bot_profissional_bot
   ```
   Copie o TOKEN gerado

### 2. Criar Banco de Dados (Supabase - Gratuito)

1. Acesse [supabase.com](https://supabase.com)
2. Crie uma conta gratuita
3. Crie um novo projeto
4. Vá em `SQL Editor` e execute o conteúdo do arquivo `database.sql`
5. Copie a URL e a chave anônima (Settings > API)

### 3. Configurar Projeto

```bash
cd backend
npm install
```

Crie o arquivo `.env`:
```bash
cp .env.example .env
```

Edite `.env` com seus dados:
```env
TELEGRAM_BOT_PACIENTE=seu_token_bot_paciente
TELEGRAM_BOT_PROFISSIONAL=seu_token_bot_profissional
SUPABASE_URL=sua_url_supabase
SUPABASE_KEY=sua_chave_supabase
PORT=3000
```

### 4. Rodar o Sistema

```bash
npm run dev
```

Ou rodar cada componente separadamente:
```bash
# Terminal 1
npm run bot-paciente

# Terminal 2
npm run bot-profissional

# Terminal 3 (opcional - API REST)
npm start
```

## 📱 Como Testar

### Teste 1: Agendamento Básico

1. Abra o Telegram e busque seu bot de pacientes
2. Digite `/start`
3. Digite `1` para agendar
4. Escolha um horário
5. Confirme com `SIM`

### Teste 2: Consultar Agenda (Profissional)

1. Abra o bot do profissional
2. Digite: `como está quinta`
3. Veja a agenda do dia

### Teste 3: Reagendamento em Massa (KILLER FEATURE)

1. Agende 3 consultas para quinta-feira (use o bot de pacientes)
2. No bot do profissional, digite: `bloquear quinta`
3. Confirme com `SIM`
4. **O sistema automaticamente:**
   - Bloqueia todos os horários de quinta
   - Calcula 3 melhores alternativas para cada paciente
   - Envia mensagem personalizada para cada um
   - Aguarda resposta e atualiza agenda

## 🏗️ Arquitetura

```
┌─────────────────────┐
│  Telegram Bot API   │ (Gratuito)
│  - Bot Pacientes    │
│  - Bot Profissional │
└──────────┬──────────┘
           │
┌──────────▼──────────┐
│  Backend Node.js    │
│  - Lógica negócio   │
│  - Reagendamento    │
│  - NLP simples      │
└──────────┬──────────┘
           │
┌──────────▼──────────┐
│  Supabase (PostgreSQL) │
│  - Agendas          │
│  - Profissionais    │
└─────────────────────┘
```

## 💰 Custos

- **Telegram:** R$ 0/mês (gratuito ilimitado)
- **Supabase:** R$ 0/mês (até 500MB)
- **Servidor:** R$ 0/mês (Railway/Render free tier)

**Total: R$ 0/mês** ✅

## 🔧 Próximos Passos

### Para Produção:
1. Migrar para WhatsApp Business API
2. Adicionar autenticação de profissionais
3. Criar painel web (Next.js)
4. Implementar NLP avançado (GPT-4)
5. Adicionar comandos de voz
6. Dashboard de analytics

### Melhorias MVP:
- [ ] Pedir nome do paciente no primeiro agendamento
- [ ] Confirmação automática 24h antes
- [ ] Histórico de consultas
- [ ] Múltiplos profissionais
- [ ] Tipos de consulta (duração variável)

## 📊 Estrutura do Banco

```sql
profissionais
├── id (UUID)
├── nome
├── telefone
└── especialidade

agendas
├── id (UUID)
├── profissional_id (FK)
├── horario (TIMESTAMP)
├── duracao_minutos (INT)
├── paciente_nome (TEXT)
├── paciente_telegram (TEXT)
└── status (livre|confirmado|cancelado|bloqueado)
```

## 🐛 Troubleshooting

**Bots não respondem:**
- Verifique se os tokens estão corretos no `.env`
- Confirme que `npm run dev` está rodando sem erros

**Erro de conexão com Supabase:**
- Verifique URL e KEY no `.env`
- Confirme que executou o `database.sql`

**Reagendamento não funciona:**
- Verifique se há horários livres disponíveis
- Confirme que os pacientes têm `paciente_telegram` preenchido

## 📝 Licença

MIT - Livre para uso e modificação
