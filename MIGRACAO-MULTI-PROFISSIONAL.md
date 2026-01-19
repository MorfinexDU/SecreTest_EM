# 🚀 MIGRAÇÃO PARA MULTI-PROFISSIONAL

## 📋 Passo a Passo

### 1️⃣ Atualizar Banco de Dados (5 min)

Acesse seu Supabase:
1. Vá em https://supabase.com/dashboard/project/zblxoqigdnbnxmbyygpj
2. Clique em **SQL Editor** (ícone de código no menu lateral)
3. Clique em **New Query**
4. Copie TODO o conteúdo do arquivo `migration-multi-profissional.sql`
5. Cole no editor
6. Clique em **RUN** (ou pressione Ctrl+Enter)
7. Aguarde a mensagem: "Migração concluída!"

### 2️⃣ Rodar Novos Bots

```bash
cd backend

# Rodar bot de pacientes
npm run bot-paciente

# Em outro terminal, rodar bot profissional
npm run bot-profissional
```

---

## 🧪 TESTE COMPLETO

### Teste 1: Cadastro de Profissional

1. Abra o Telegram
2. Busque: `@ProfiTestEM_bot`
3. Digite: `/start`

**Esperado:**
```
👋 Bem-vindo!
Vamos criar sua conta.
Qual seu nome completo?
```

4. Digite: `Dr. João Silva`
5. Digite especialidade: `Cardiologia`
6. Digite telefone: `(11) 99999-9999`

**Esperado:**
```
✅ Conta criada com sucesso!

📋 Nome: Dr. João Silva
🏥 Especialidade: Cardiologia
📞 Telefone: (11) 99999-9999

🔗 Seu link para pacientes:
t.me/SecreTestEM_bot?start=drjoaosilva

📅 Horários criados: próximas 4 semanas (seg-sex, 8h-18h)
```

7. **COPIE O LINK** (você vai usar no próximo teste)

---

### Teste 2: Paciente Agendando

1. Abra o link copiado no navegador ou Telegram
   - Exemplo: `t.me/SecreTestEM_bot?start=drjoaosilva`

**Esperado:**
```
👋 Olá! Você foi indicado por:

👨⚕️ Dr. João Silva
📋 Cardiologia

Para agendar, preciso de alguns dados.

Qual seu nome completo?
```

2. Digite: `Maria Santos`
3. Digite telefone: `(11) 88888-8888`

**Esperado:**
```
✅ Cadastro concluído!

📋 Nome: Maria Santos
📞 Telefone: (11) 88888-8888

Agora você pode agendar consultas com Dr. João Silva.

1️⃣ Agendar consulta
2️⃣ Ver meu agendamento
```

4. Digite: `1`

**Esperado:**
```
📅 Horários disponíveis com Dr. João Silva:

1. Seg, 20 jan às 8:00
2. Seg, 20 jan às 9:00
3. Seg, 20 jan às 10:00
...

💬 Digite o número do horário desejado:
```

5. Digite: `1`
6. Digite: `SIM`

**Esperado:**
```
✅ Agendamento confirmado!

📅 Seg, 20 jan às 8:00
👨⚕️ Dr. João Silva
⏱️ Duração: 50 minutos

📲 Você receberá uma confirmação 24h antes.
```

---

### Teste 3: Profissional Consultando Agenda

1. Volte para o bot profissional: `@ProfiTestEM_bot`
2. Digite: `como está segunda`

**Esperado:**
```
📅 Segunda, 20 jan:

🟢 8:00 - Maria Santos
⚪ 9:00 - Livre
⚪ 10:00 - Livre
...

📊 Total: 1 ocupados, 9 livres, 0 bloqueados
```

---

### Teste 4: Reagendamento em Massa (KILLER FEATURE)

1. Agende mais 2 pacientes para segunda (repita Teste 2 com nomes diferentes)
2. No bot profissional, digite: `bloquear segunda`
3. Digite: `SIM`

**Esperado:**
```
✅ Segunda, 20 jan bloqueado!

📋 3 paciente(s) afetado(s)

🤖 Iniciando reagendamento automático...

✅ Maria Santos: mensagem enviada com 3 opções
✅ João Pedro: mensagem enviada com 3 opções
✅ Ana Costa: mensagem enviada com 3 opções

✅ Reagendamento em massa concluído!
```

4. **Verifique o bot de pacientes** - cada um recebeu mensagem personalizada!

---

### Teste 5: Múltiplos Profissionais

1. Abra o bot profissional em OUTRO dispositivo/conta Telegram
2. Digite: `/start`
3. Cadastre outro profissional: `Dra. Ana Oliveira` / `Psicologia`

**Esperado:**
- Cada profissional tem seu próprio link
- Cada profissional vê apenas seus pacientes
- Agendas são completamente isoladas

---

## ✅ Validação de Sucesso

- [ ] Profissional consegue se cadastrar sozinho
- [ ] Link personalizado é gerado automaticamente
- [ ] Paciente se cadastra via link do profissional
- [ ] Paciente vê apenas horários do SEU profissional
- [ ] Profissional vê apenas SEUS pacientes
- [ ] Reagendamento em massa funciona isolado por profissional
- [ ] Múltiplos profissionais podem usar o mesmo bot

---

## 🔧 Comandos Úteis

### Profissional:
```
/start              - Cadastrar ou fazer login
como está quinta    - Ver agenda de quinta
bloquear sexta      - Bloquear sexta + reagendar pacientes
resumo semana       - Visão geral 7 dias
meu link            - Ver link para pacientes
```

### Paciente:
```
[Acessar via link do profissional]
1 - Agendar
2 - Remarcar
3 - Cancelar
4 - Ver agendamento
```

---

## 🐛 Troubleshooting

**"Profissional não encontrado":**
- Verifique se o link está correto
- Confirme que o profissional se cadastrou

**"Erro ao buscar profissional":**
- Verifique se a migração SQL foi executada
- Rode: `npm run test-db` para testar conexão

**Bots não respondem:**
- Pare os bots antigos (Ctrl+C)
- Rode as novas versões: `npm run bot-paciente` e `npm run bot-profissional`

---

## 📊 Verificar no Banco

Acesse Supabase → Table Editor:

**profissionais:**
- Deve ter coluna `codigo_unico`
- Deve ter coluna `telegram_id`

**pacientes:**
- Nova tabela criada
- Vinculada a `profissional_id`

**agendas:**
- Deve ter coluna `paciente_id`
- Não usa mais `paciente_nome` e `paciente_telegram`

---

## 🎉 Próximos Passos

Após validar:
1. Commit e push para GitHub
2. Testar com profissionais reais
3. Coletar feedback
4. Iterar!
