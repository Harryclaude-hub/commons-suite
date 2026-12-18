// Push notifications need real keys and a push service. The demo accepts the calls and does nothing.
const subscriber = { pushTextMessage: async () => ({}), pushMessage: async () => ({}) };
const server = { subscribe: () => subscriber };
export const ApplicationServer = { new: async () => server };
export const importVapidKeys = async () => ({});
export const generateVapidKeys = async () => ({});
export const exportApplicationServerKey = async () => ({});
export const Urgency = { VeryLow: "very-low", Low: "low", Normal: "normal", High: "high" };
export const PushMessageError = class extends Error {};
export const exportVapidKeys = async () => ({ publicKey: {}, privateKey: {} });
