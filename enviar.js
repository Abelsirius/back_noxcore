// api/enviar.js

const admin = require('firebase-admin');
const webpush = require('web-push');

// --- CARGA SEGURA DE VARIABLES DE ENTORNO ---
if (!process.env.FIREBASE_SERVICE_ACCOUNT) {
    throw new Error('La variable FIREBASE_SERVICE_ACCOUNT no está definida.');
}
const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);

const vapikeys = {
    "publicKey": process.env.VAPID_PUBLIC_KEY,
    "privateKey": process.env.VAPID_PRIVATE_KEY
}

if (!vapikeys.publicKey || !vapikeys.privateKey) {
    throw new Error("Las claves VAPID (VAPID_PUBLIC_KEY/PRIVATE_KEY) son obligatorias y no están configuradas.");
}

// --- INICIALIZACIÓN DE FIREBASE Y WEB-PUSH ---
if (!admin.apps.length) {
    admin.initializeApp({
        credential: admin.credential.cert(serviceAccount)
    });
}

webpush.setVapidDetails(
    "mailto:noxcore@yourdomain.org",
    vapikeys.publicKey,
    vapikeys.privateKey
);

const db = admin.firestore();
const SUBSCRIPTION_COLLECTION = 'pushSubscriptions';

/**
 * Serverless Function para enviar notificaciones a todos los suscriptores.
 * @param {object} req - Objeto de solicitud de Vercel.
 * @param {object} res - Objeto de respuesta de Vercel.
 */
module.exports = async (req, res) => {
    // 1. Solo aceptar peticiones POST (o el método que use para disparar el envío)
    if (req.method !== 'POST') {
        return res.status(405).json({ error: "Método no permitido. Use POST." });
    }
    
    console.log('Iniciando envío de notificaciones...');

    try {
        // 2. Obtener todas las suscripciones
        const snapshot = await db.collection(SUBSCRIPTION_COLLECTION).get();
        const subscriptions = snapshot.docs.map(doc => doc.data().subscription);

        if (subscriptions.length === 0) {
            return res.status(200).json({ message: "No hay suscriptores registrados." });
        }
        
        // 3. Crear el payload de la notificación
        const payload = JSON.stringify({
            "notification": {
                "title": "Notificación noxcore_proyect",
                "body": `Mensaje enviado a ${subscriptions.length} usuarios.`,
                "vibrate": [100, 50, 100],
                "actions": [{ "action": "explore", "title": "Ir al sitio" }]
            }
        });

        // 4. Enviar las notificaciones de forma concurrente
        const sendPromises = subscriptions.map(sub => 
            webpush.sendNotification(sub, payload)
                .catch(error => {
                    // Solo loguear el error y continuar, no queremos que un fallo detenga a los demás
                    console.error(`Fallo al enviar a una suscripción (Status ${error.statusCode}):`, sub.endpoint.substring(0, 50));
                    // Opcional: eliminar la suscripción si es 410 Gone (expirada)
                    // if (error.statusCode === 410) { db.collection(SUBSCRIPTION_COLLECTION).doc(sub.endpoint).delete(); }
                })
        );

        // Esperar a que todos los envíos se completen (éxito o fallo)
        await Promise.allSettled(sendPromises);

        // 5. Enviar la respuesta final
        res.status(200).json({
            success: true,
            data: `Proceso de envío finalizado. Se intentó notificar a ${subscriptions.length} suscriptores.`
        });

    } catch (error) {
        console.error('Error fatal durante el proceso de envío:', error);
        res.status(500).json({ 
            error: "Error interno del servidor durante el envío.",
            details: error.message 
        });
    }
};