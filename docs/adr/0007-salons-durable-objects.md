# Des salons privés tenus par Cloudflare Durable Objects

Chaque salon de Parisdle est un Durable Object qui garde ses joueurs, sa partie et sa discussion, et diffuse l’état par WebSocket. Cette brique tourne dans le Worker existant, sur l’offre gratuite, et s’endort entre deux messages.

Un serveur WebSocket sur le VPS aurait ajouté un service à surveiller et lié les salons à une seule machine. Interroger D1 en boucle aurait consommé l’offre gratuite sans donner de temps réel.

La classe `Room` est créée par la migration `v1` de Wrangler avec le stockage SQLite, seul disponible sur l’offre gratuite. Renommer ou supprimer cette classe demande une nouvelle migration et efface les salons ouverts.
