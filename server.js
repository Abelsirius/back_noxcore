// --- IMPORTACIONES ---
const webpush = require('web-push');
const express = require('express');
const cors = require('cors');
const admin = require('firebase-admin');

// --- CARGA SEGURA DE VARIABLES DE ENTORNO ---
// 1. Clave de Servicio de Firebase (JSON)
if (!process.env.FIREBASE_SERVICE_ACCOUNT) {
    throw new Error('La variable de entorno FIREBASE_SERVICE_ACCOUNT no está definida en Vercel.');
}
const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);

// 2. VAPID Keys
const vapikeys = {
    "publicKey": process.env.VAPID_PUBLIC_KEY,
    "privateKey": process.env.VAPID_PRIVATE_KEY
}

// Verifica que las claves VAPID estén cargadas (para evitar fallos si faltan)
if (!vapikeys.publicKey || !vapikeys.privateKey) {
    console.error("ADVERTENCIA: Las claves VAPID (VAPID_PUBLIC_KEY/PRIVATE_KEY) no están configuradas.");
}

// --- CONFIGURACIÓN DE FIREBASE ADMIN ---
admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
});

const db = admin.firestore();
const SUBSCRIPTION_COLLECTION = 'pushSubscriptions';

// --- CONFIGURACIÓN DE WEB-PUSH ---
webpush.setVapidDetails(
    "mailto:abel:example@yourdomain.org", // Mantén el mismo email o usa una variable de entorno
    vapikeys.publicKey,
    vapikeys.privateKey
);

// --- CONFIGURACIÓN DE EXPRESS ---
const app = express();

// Middleware
app.use(express.json()); 
app.use(express.urlencoded({ extended: false }));
app.use(cors());

// --- LÓGICA DE NOTIFICACIONES (MISMAS FUNCIONES) ---

const guardarSuscripcion = async (req, res) => {
    // ... Tu función original aquí ...
    const subscription = req.body;
    if (!subscription || !subscription.endpoint) {
        return res.status(400).send({ error: "Falta la suscripción." });
    }

    try {
        await db.collection(SUBSCRIPTION_COLLECTION).doc(subscription.endpoint).set({
            subscription: subscription,
            timestamp: admin.firestore.FieldValue.serverTimestamp()
        });

        console.log('Suscripción guardada en Firestore:', subscription.endpoint.substring(0, 50));
        res.status(201).send({ message: "Suscripción registrada en Firebase." });

    } catch (error) {
        console.error('Error al guardar en Firestore:', error);
        res.status(500).send({ error: "Fallo al guardar la suscripción." });
    }
}

const enviarNotificacion = async (req, res) => {
    // ... Tu función original aquí ...
    console.log('Iniciando envío de notificaciones...');
    
    const snapshot = await db.collection(SUBSCRIPTION_COLLECTION).get();
    const subscriptions = snapshot.docs.map(doc => doc.data().subscription);

    if (subscriptions.length === 0) {
        return res.status(200).send({ message: "No hay suscriptores registrados." });
    }

    const payload = JSON.stringify({
        "notification": {
            "title": "Notificación noxcore_proyect",
            "body": `Mensaje enviado a ${subscriptions.length} usuarios.`,
            "vibrate": [100, 50, 100],
            "actions": [{ "action": "explore", "title": "Ir al sitio" }]
        }
    });

    const sendPromises = subscriptions.map(sub => 
        webpush.sendNotification(sub, payload)
            .catch(error => {
                console.error(`Fallo al enviar a una suscripción (Status ${error.statusCode}):`, sub.endpoint.substring(0, 50));
            })
    );

    await Promise.allSettled(sendPromises);

    res.status(200).send({
        data: `Notificación enviada (o intentada) a ${subscriptions.length} suscriptores.`
    });
}

// --- RUTAS ---
app.route('/api/enviar').post(enviarNotificacion);
app.route('/api/subscribe').post(guardarSuscripcion); 

// --- EXPORTAR LA APP PARA VERCEL ---
// ESTO REEMPLAZA A app.listen()
module.exports = app;