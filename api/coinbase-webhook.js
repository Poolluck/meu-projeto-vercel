import { Webhook } from 'coinbase-commerce-node';
import admin from 'firebase-admin';

// Inicializa o Firebase Admin SDK (de forma segura para ambiente serverless)
if (!admin.apps.length) {
  try {
    const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount)
    });
  } catch (error) {
    console.error('Firebase Admin initialization error', error.stack);
  }
}

const db = admin.firestore();

// Configuração para desativar o parser de corpo da Vercel e ler o corpo bruto
export const config = {
  api: {
    bodyParser: false,
  },
};

// Função para converter a stream da requisição em um buffer
async function buffer(readable) {
  const chunks = [];
  for await (const chunk of readable) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  return Buffer.concat(chunks);
}

// Função principal do webhook
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).end('Method Not Allowed');
  }

  try {
    const rawBody = await buffer(req);
    const signature = req.headers['x-cc-webhook-signature'];
    const webhookSecret = process.env.COINBASE_WEBHOOK_SECRET;

    const event = Webhook.verifyEventBody(rawBody.toString(), signature, webhookSecret);

    if (event.type === 'charge:confirmed') {
      console.log('Pagamento confirmado!', event.id);
      const { groupId, userId, userName } = event.data.metadata;
      
      const projectId = "sorteio-dapp"; // Seu Project ID do Firebase
      const groupRef = db.collection(`artifacts/${projectId}/public/data/groups`).doc(groupId);

      await db.runTransaction(async (transaction) => {
        const groupDoc = await transaction.get(groupRef);
        if (!groupDoc.exists) throw new Error(`Webhook: Grupo ${groupId} não encontrado!`);
        
        const data = groupDoc.data();
        if (data.participantIds && data.participantIds.includes(userId)) {
          console.log(`Webhook: Usuário ${userId} já está no grupo ${groupId}.`);
          return;
        }

        transaction.update(groupRef, {
          participants: admin.firestore.FieldValue.arrayUnion({ userId, userName }),
          participantIds: admin.firestore.FieldValue.arrayUnion(userId)
        });
        console.log(`Webhook: Usuário ${userId} adicionado ao grupo ${groupId} com sucesso.`);
      });
    }

    res.status(200).send('Webhook recebido com sucesso.');
  } catch (error) {
    console.error('Erro ao processar webhook:', error.message);
    res.status(400).send(`Webhook Error: ${error.message}`);
  }
}