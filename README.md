# HypnoPiano•° — V0.2
**L’art de la dérive hypnomusicale.** Choisis trois mots, improvise de 1 à 6 minutes, découvre ton univers et son odyssée. Sans voix, sans LLM, sans compte.

## Utilisation
- Ouvrir https://pierkiroule.github.io/HypnoPiano/ dans Chrome ou Edge, connecter le piano via USB MIDI, cliquer sur Relier mon piano.
- Dans le diagnostic, vérifier le compteur de notes, les ports, le test Do + quatre échos et le canal de sortie. Les couches MIDI sont jouées par le piano lui-même, sans réinjection audio. Garder Local Control actif. Le canal 1 peut modifier le timbre ou les réglages natifs sur certains pianos : privilégier les canaux 2 et suivants.
- Choisir trois mots et la durée. Le générateur mélange les ADN de trois tags, deux couches MIDI, une dramaturgie adaptative et une bulle Three.js.
- Optionnel : sélectionner explicitement l’entrée USB audio du piano avant la traversée. Autoriser l’accès audio au site si les noms des périphériques sont masqués. Aucun micro par défaut, aucun monitoring. Audio Loopback Off recommandé sur le CLP-825.
- À la fin : titre, odyssée fondée sur les gestes MIDI observés, conservation locale ou dissolution. Aucun diagnostic ou test psychométrique.
- Exports : MIDI, fiche .hypno (ADN et traces, sans audio), WAV 24 bits masterisé si capture audio, MP3 320 kbps (32/44,1/48 kHz), vidéo MP4 si encodeur compatible, sinon WebM. Le film est rendu en temps réel à partir de la trace visuelle et de la bande sonore masterisée ; maintenir l’onglet visible pendant le rendu.
- Les univers conservés sont stockés dans IndexedDB sur cet appareil. La suppression des données navigateur efface la constellation. Exporter ses créations pour les sauvegarder.

## Moteurs
- src/main.tsx : orchestration, connexion MIDI et grains adaptés de MorphoPiano, limite de polyphonie, nettoyage des notes, diagnostic.
- src/universe.ts : génétique procédurale, dramaturgie, grammaire narrative et morphogenèse Three.js.
- src/media.ts : capture PCM via AudioWorklet, mastering hors ligne (filtre, EQ, compression douce, largeur stéréo, contrôle de crête), export et galerie.
- src/mp3.worker.ts : encodeur local 320 kbps adapté de MyPianow, sous LGPL-3.0-only. Les notices et sources correspondantes sont distribuées dans /licenses/.

## Développer
Node.js 24 : npm install, npm test, npm run dev. npm run build exécute les tests et génère les notices de licences avant Vite. Déploiement automatique par GitHub Pages depuis main. Aucun Vercel.

## Limites à valider
Matériel CLP-825, navigateur et codecs réels, synchronisation audio/visuel, consommation mémoire pendant les longues traversées, qualité sonore et persistance. Le mastering est algorithmique, sans mesure LUFS/true peak certifiée. La capture USB reste un mix stéréo et ne permet pas de spatialiser séparément chaque couche MIDI. Le binaural 360° indépendant et l’import de fichiers .hypno ne sont pas inclus dans cette version. Le son original dépend du piano, des réglages et de la source USB sélectionnée.
