# Açaí da Casa

Sistema para uma açaiteria com 1 ou 2 atendentes. Funciona no computador, no tablet e no celular.

## Como abrir

Os dados ficam em um banco **PostgreSQL**. Crie o arquivo `.env.local` na pasta do projeto:

```
DATABASE_URL="postgresql://usuario:senha@servidor/banco?sslmode=verify-full"
```

Depois:

```bash
npm install       # só na primeira vez
npm run db:setup  # cria as tabelas (pode repetir, não apaga nada)
npm run build
npm run start
```

Abra http://localhost:3000. Precisa de internet para registrar vendas.

## Perfis de acesso

| Perfil | O que acessa |
|---|---|
| Atendente | Nova venda e as vendas do dia. Pode abrir o caixa para vender. |
| Administrador | Tudo, incluindo cancelar vendas, dar desconto, fechar caixa e cadastrar usuários. |

Cada pessoa entra com **usuário e senha** (mínimo de 6 caracteres). Na primeira abertura o sistema pede para criar o administrador. As atendentes são cadastradas em **Ajustes → Usuários e acesso**. O administrador sai sozinho após 10 minutos parado.

Guarde a senha do administrador: não há recuperação. No aparelho do balcão, não deixe o navegador salvar essa senha. O backup não leva usuários nem senhas. Cadastrar um segundo administrador evita ficar sem acesso.

## Primeiros passos

1. **Ajustes:** nome da loja, usuários, meta diária e fidelidade.
2. **Cardápio:** informe o preço do quilo do açaí e confira os demais itens (os que vêm prontos são só exemplos).
3. **Estoque:** coloque as quantidades reais e o mínimo de cada insumo.
4. **Caixa:** abra com o troco que está na gaveta e comece a vender.

Para conhecer antes, use **Carregar exemplo** na tela inicial e depois **Ajustes → Apagar tudo**.

## Rotina do dia

| Quando | O que fazer |
|---|---|
| Ao abrir | Abrir o caixa |
| A cada cliente | Nova venda (tecla `N`) → Açaí → digitar o peso → Cobrar (a venda já entra no caixa) |
| Ao pagar uma conta | Caixa → Despesa |
| Ao fechar | Contar a gaveta → Fechar caixa |
| Toda semana | Ajustes → Baixar backup |

## Venda no peso

O açaí é cobrado por quilo: pese o copo já montado (com a tara descontada na balança) e digite os gramas. Os complementos entram no peso; marcar quais foram é opcional e serve para estoque e relatório. Bebidas e outros itens continuam por unidade.

Quem já usava o sistema com tamanhos precisa rodar `npm run db:setup` antes de abrir a versão nova: os tamanhos antigos saem da venda e aparece o item **Açaí no peso**, sem preço, para o administrador preencher no Cardápio.

## Dados e segurança

- Tudo fica no banco, então vários aparelhos veem as mesmas vendas (a tela se atualiza a cada 30 segundos e ao voltar para ela).
- Preços, permissões, estoque e fidelidade são conferidos no servidor. A atendente não recebe dados de caixa, despesas ou estoque.
- A tela do administrador carrega os últimos 120 dias. O banco guarda tudo.
- O arquivo de backup em Ajustes cobre esses 120 dias e não leva usuários. **Restaurar um arquivo substitui o banco inteiro**, inclusive o histórico mais antigo. Para cópia completa, use o backup do próprio provedor do banco.

O sistema não emite nota fiscal nem processa pagamentos; ele só registra a forma de pagamento usada.
