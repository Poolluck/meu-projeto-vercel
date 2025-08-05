import { Client, resources } from 'coinbase-commerce-node';

Client.init(process.env.COINBASE_API_KEY);
const { Charge } = resources;

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).end('Method Not Allowed');
  }

  const { groupId, userId, userName, amount, groupName, redirect_url, cancel_url } = req.body;

  if (!groupId || !userId || !amount) {
    return res.status(400).json({ message: "Dados incompletos para criar a cobrança." });
  }

  const chargeData = {
    name: `Participação no Sorteio: ${groupName}`,
    description: `Pagamento para entrar no grupo #${groupId}`,
    local_price: {
      amount: amount.toString(),
      currency: 'USD'
    },
    pricing_type: 'fixed_price',
    metadata: {
      groupId,
      userId,
      userName
    },
    redirect_url,
    cancel_url
  };

  try {
    const charge = await Charge.create(chargeData);
    res.status(200).json({ hosted_url: charge.hosted_url });
  } catch (error) {
    console.error('Erro ao criar cobrança na Coinbase:', error);
    res.status(500).json({ message: "Erro no gateway de pagamento." });
  }
}