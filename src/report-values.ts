// Existing values in the shared status feed and agent API. Keep them independent of the viewer's language.
export const states = {
	pending: "En attente",
	waitingTelemetry: "En attente de télémétrie",
	connected: "Connectée",
	offline: "Hors ligne",
	stale: "Télémétrie expirée",
	setup: "À configurer",
};

export const errors = {
	configuration: "Vérifier la configuration et le Trousseau",
	mqtt: "Erreur MQTT",
	subscription: "Abonnement refusé",
	network: "Vérifier réseau, certificat et code LAN",
};

export const unknownFilament = "Non identifié";

// Translate only plugin-generated values, not arbitrary firmware strings.
export function reportKey<T extends Record<string, string>>(values: T, raw: string) {
	for (const key in values) if (values[key] === raw) return key;
	return undefined;
}
