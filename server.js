// api/subscribe.js

const admin = require('firebase-admin');

// --- CARGA SEGURA DE VARIABLES DE ENTORNO ---
if (!process.env.FIREBASE_SERVICE_ACCOUNT) {
    throw new Error('La variable FIREBASE_SERVICE_ACCOUNT no está definida.');
}
const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);

// --- INICIALIZACIÓN DE FIREBASE ADMIN (solo si no está ya inicializada) ---
if (!admin.apps.length) {
    admin.initializeApp({
        credential: admin.credential.cert(serviceAccount)
    });
}

const db = admin.firestore();
const SUBSCRIPTION_COLLECTION = 'pushSubscriptions';

/**
 * Serverless Function para guardar una nueva suscripción de Web Push.
 * @param {object} req - Objeto de solicitud de Vercel (contiene el body JSON).
 * @param {object} res - Objeto de respuesta de Vercel.
 */
module.exports = async (req, res) => {
    // 1. Solo aceptar peticiones POST
    if (req.method !== 'POST') {
        return res.status(405).json({ error: "Método no permitido. Use POST." });
    }

    const subscription = req.body;

    // 2. Validación de datos
    if (!subscription || !subscription.endpoint) {
        // Mejorar la respuesta de error para el cliente
        return res.status(400).json({ error: "Falta el objeto de suscripción o el endpoint." });
    }

    try {
        // 3. Guardar en Firestore usando el endpoint como ID
        await db.collection(SUBSCRIPTION_COLLECTION).doc(subscription.endpoint).set({
            subscription: subscription,
            timestamp: admin.firestore.FieldValue.serverTimestamp()
        });

        console.log('Suscripción guardada en Firestore:', subscription.endpoint.substring(0, 50));
        res.status(201).json({ message: "Suscripción registrada con éxito." });

    } catch (error) {
        console.error('Error al guardar en Firestore:', error);
        // Responder con un 500 para indicar un fallo en el servidor
        res.status(500).json({ 
            error: "Fallo interno al guardar la suscripción.",
            details: error.message 
        });
    }
};