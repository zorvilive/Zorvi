/* Zorvi site language preference. New-account welcome only; existing
   members and guests can change the language voluntarily at any time.
   Never sends user-generated text to a translator. */
(() => {
  'use strict';
  if (!['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase())) return;
  if (window.ZorviSiteLanguage) return;
  // Shared personal avatar renderer on all public pages using site navigation.
  const pictureScript=document.createElement('script');pictureScript.src='/assets/zorvi-profile-picture.js?v=profile-image-upload-20261209';pictureScript.async=true;document.head.append(pictureScript);
  const packs = {"en":{},"es":{"Home":"Inicio","Movies":"Películas","My List":"Mi lista","Live TV":"TV en directo","Donate":"Donar","Search":"Buscar","Play":"Reproducir","Pause":"Pausar","Resume":"Reanudar","Resume Watching":"Seguir viendo","Sign in to sync":"Iniciar sesión para sincronizar","Movie or series title":"Título de película o serie","Space":"Espacio","Delete":"Borrar","Clear":"Limpiar","Choose title":"Elegir título","Change row":"Cambiar fila","Select":"Seleccionar","Back":"Atrás","Your language, your films":"Tu idioma, tus películas","Choose the language for titles and menus, the original spoken language you want to browse, and your region.":"Elige el idioma de los títulos y menús, el idioma original que quieres explorar y tu región.","Title and menu language":"Idioma de títulos y menús","Browse movies and series originally in":"Ver películas y series originalmente en","Film recommendations for":"Recomendaciones de películas para","A streaming provider may offer other audio tracks, but Zorvi cannot create a missing dub.":"El proveedor puede ofrecer otras pistas de audio, pero Zorvi no puede crear un doblaje inexistente.","Save & Continue":"Guardar y continuar","Sign out of this TV":"Cerrar sesión en este TV","Language & Region":"Idioma y región","Welcome to Zorvi":"Te damos la bienvenida a Zorvi","Search results":"Resultados de búsqueda","Enter a title to search.":"Escribe un título para buscar.","Searching…":"Buscando…","No matching movies or series.":"No hay películas ni series coincidentes.","Search is unavailable right now. Try again.":"La búsqueda no está disponible. Inténtalo de nuevo.","Loading titles…":"Cargando títulos…","No titles are available right now.":"No hay títulos disponibles ahora.","Just Released":"Estrenos recientes","Popular for your region":"Popular en tu región","Film on Zorvi":"Película en Zorvi","Series on Zorvi":"Serie en Zorvi","Movie":"Película","Start Video":"Iniciar vídeo","Servers":"Servidores","Retry":"Reintentar","Episodes":"Episodios","Next Episode":"Siguiente episodio","Try Next":"Probar otro","Skip Intro":"Saltar intro","Source Controls":"Controles de la fuente","Back to browsing":"Volver a explorar","Loading video…":"Cargando vídeo…","Rewind 10 seconds":"Retroceder 10 segundos","Forward 10 seconds":"Avanzar 10 segundos","Playback position":"Posición de reproducción","Choose server":"Elegir servidor","Choosing a video source…":"Buscando fuente de vídeo…","Season":"Temporada","Seasons":"Temporadas","Playback not confirmed. Press Play or Retry.":"No se confirmó la reproducción. Pulsa Reproducir o Reintentar.","Sign in on TV":"Iniciar sesión en el TV","Create account on TV":"Crear cuenta en el TV","Your pairing code updates automatically every five minutes.":"El código de vinculación se actualiza automáticamente cada cinco minutos.","Scan with your phone camera":"Escanea con la cámara del teléfono","Email address":"Correo electrónico","Password":"Contraseña","Sign in":"Iniciar sesión","Create account":"Crear cuenta","Use phone pairing instead":"Vincular con el teléfono","Remote: ↑ ↓ ← → move · OK select · Back to phone pairing":"Mando: ↑ ↓ ← → mover · OK seleccionar · Atrás volver al teléfono","Sign in or create your Zorvi account here on the TV, or use your phone.":"Inicia sesión o crea tu cuenta de Zorvi en el televisor o usa el teléfono.","STEP 1 — PHONE OR COMPUTER":"PASO 1 — TELÉFONO U ORDENADOR","STEP 2 — ENTER THIS CODE ON YOUR PHONE":"PASO 2 — INTRODUCE ESTE CÓDIGO EN EL TELÉFONO","Sign in securely using your Fire TV keyboard. Passwords are sent only to Zorvi over HTTPS, never stored by this screen.":"Inicia sesión con seguridad con el teclado de Fire TV. Zorvi recibe la contraseña por HTTPS y no la guarda en esta pantalla.","Code refreshes automatically every five minutes.":"El código se renueva automáticamente cada cinco minutos.","Connecting…":"Conectando…","Checking your account…":"Comprobando tu cuenta…","Waiting for your phone to connect…":"Esperando la conexión del teléfono…","More":"Más","Profile":"Perfil","Settings":"Ajustes","Language":"Idioma","Site language":"Idioma del sitio","Appearance":"Apariencia","Sign out":"Cerrar sesión","Sign up":"Registrarse","Watch Together":"Ver juntos","Continue Watching":"Seguir viendo","Popular Movies":"Películas populares","Notifications":"Notificaciones","Save":"Guardar","Cancel":"Cancelar","Close":"Cerrar","Next":"Siguiente","Previous":"Anterior","Download":"Descargar","Help Center":"Centro de ayuda","Get the App":"Descargar la aplicación","Get TV App":"Descargar la aplicación para TV","Account Settings":"Configuración de la cuenta","Display name":"Nombre para mostrar","Recent Updates":"Actualizaciones recientes","Genre":"Género","Genres":"Géneros","Year":"Año","Sort by":"Ordenar por","Most popular":"Más populares","Highest rated":"Mejor valoradas","Recently released":"Estrenos recientes","All genres":"Todos los géneros","All languages":"Todos los idiomas","Settings saved":"Ajustes guardados","Save settings":"Guardar ajustes","Loading…":"Cargando…","Try again":"Intentarlo de nuevo","Select a country…":"Selecciona un país…"},"fr":{"Home":"Accueil","Movies":"Films","Series":"Séries","My List":"Ma liste","Live TV":"TV en direct","Donate":"Faire un don","Search":"Rechercher","Play":"Lire","Resume":"Reprendre","Resume Watching":"Reprendre la lecture","Sign in to sync":"Se connecter pour synchroniser","Movie or series title":"Titre de film ou de série","Space":"Espace","Delete":"Effacer","Clear":"Vider","Choose title":"Choisir un titre","Change row":"Changer de ligne","Select":"Sélectionner","Back":"Retour","Your language, your films":"Votre langue, vos films","Choose the language for titles and menus, the original spoken language you want to browse, and your region.":"Choisissez la langue des titres et des menus, la langue originale des contenus et votre région.","Title and menu language":"Langue des titres et menus","Browse movies and series originally in":"Voir les films et séries en langue originale","Film recommendations for":"Recommandations de films pour","A streaming provider may offer other audio tracks, but Zorvi cannot create a missing dub.":"Une plateforme peut proposer d'autres pistes audio, mais Zorvi ne peut pas créer un doublage absent.","Save & Continue":"Enregistrer et continuer","Sign out of this TV":"Se déconnecter de cette TV","Language & Region":"Langue et région","Welcome to Zorvi":"Bienvenue sur Zorvi","Search results":"Résultats de recherche","Enter a title to search.":"Saisissez un titre à rechercher.","Searching…":"Recherche…","No matching movies or series.":"Aucun film ni série correspondant.","Search is unavailable right now. Try again.":"Recherche indisponible. Réessayez.","Loading titles…":"Chargement des titres…","No titles are available right now.":"Aucun titre disponible pour le moment.","Just Released":"Nouveautés","Popular for your region":"Populaire dans votre région","Film on Zorvi":"Film sur Zorvi","Series on Zorvi":"Série sur Zorvi","Movie":"Film","Start Video":"Lancer la vidéo","Servers":"Serveurs","Retry":"Réessayer","Episodes":"Épisodes","Next Episode":"Épisode suivant","Try Next":"Essayer un autre","Skip Intro":"Passer l'intro","Source Controls":"Commandes du lecteur","Back to browsing":"Retour au catalogue","Loading video…":"Chargement vidéo…","Rewind 10 seconds":"Reculer de 10 secondes","Forward 10 seconds":"Avancer de 10 secondes","Playback position":"Position de lecture","Choose server":"Choisir un serveur","Choosing a video source…":"Recherche d'une source vidéo…","Season":"Saison","Seasons":"Saisons","Playback not confirmed. Press Play or Retry.":"Lecture non confirmée. Appuyez sur Lire ou Réessayer.","Sign in on TV":"Se connecter sur la TV","Create account on TV":"Créer un compte sur la TV","Your pairing code updates automatically every five minutes.":"Le code d'association est renouvelé automatiquement toutes les cinq minutes.","Scan with your phone camera":"Scannez avec l'appareil photo de votre téléphone","Email address":"Adresse e-mail","Password":"Mot de passe","Sign in":"Se connecter","Create account":"Créer un compte","Use phone pairing instead":"Associer avec le téléphone","Remote: ↑ ↓ ← → move · OK select · Back to phone pairing":"Télécommande : ↑ ↓ ← → déplacer · OK choisir · Retour au téléphone","Sign in or create your Zorvi account here on the TV, or use your phone.":"Connectez-vous ou créez votre compte Zorvi sur la TV ou avec votre téléphone.","STEP 1 — PHONE OR COMPUTER":"ÉTAPE 1 — TÉLÉPHONE OU ORDINATEUR","STEP 2 — ENTER THIS CODE ON YOUR PHONE":"ÉTAPE 2 — SAISISSEZ CE CODE SUR VOTRE TÉLÉPHONE","Sign in securely using your Fire TV keyboard. Passwords are sent only to Zorvi over HTTPS, never stored by this screen.":"Connectez-vous en sécurité avec le clavier Fire TV. Le mot de passe est envoyé à Zorvi par HTTPS et n'est pas conservé ici.","Code refreshes automatically every five minutes.":"Le code est renouvelé automatiquement toutes les cinq minutes.","Connecting…":"Connexion…","Checking your account…":"Vérification du compte…","Waiting for your phone to connect…":"En attente de votre téléphone…","More":"Plus","Profile":"Profil","Settings":"Paramètres","Language":"Langue","Site language":"Langue du site","Choose your language":"Choisissez votre langue","Apply language":"Appliquer la langue","Account":"Compte","Account Settings":"Paramètres du compte","Appearance":"Apparence","Customize layout":"Personnaliser l'affichage","Sign out":"Se déconnecter","Sign up":"S'inscrire","Register":"S'inscrire","Log in":"Se connecter","Your Profile":"Votre profil","Your account":"Votre compte","TV Series":"Séries TV","Anime":"Animés","Trending":"Tendances","Trending Now":"Tendances du moment","Coming Soon":"Bientôt","New Releases":"Nouveautés","Recently Added":"Ajouts récents","For You":"Pour vous","Continue Watching":"Reprendre la lecture","Watchlist":"Liste à regarder","Shared Lists":"Listes partagées","Friends":"Amis","Friends & Watch Parties":"Amis et séances partagées","Watch Together":"Regarder ensemble","Sports":"Sports","Music":"Musique","Search titles":"Rechercher des titres","Search movies and series":"Rechercher des films et des séries","Search movies, TV shows and anime":"Rechercher films, séries et animés","Explore":"Explorer","Explore titles":"Explorer les titres","Explore more titles":"Découvrir plus de titres","Browse":"Parcourir","Discover":"Découvrir","Discover More":"En découvrir plus","Collections":"Collections","Genres":"Genres","Genre":"Genre","All genres":"Tous les genres","All languages":"Toutes les langues","Year":"Année","Any year":"Toutes les années","Sort by":"Trier par","Most popular":"Les plus populaires","Highest rated":"Les mieux notés","Recently released":"Sorties récentes","Alphabetical":"Ordre alphabétique","All":"Tout","Popular":"Populaire","Latest":"Récent","Pause":"Pause","Watch Now":"Regarder","Watch now":"Regarder","Start Watching":"Commencer à regarder","Watch Trailer":"Voir la bande-annonce","Trailer":"Bande-annonce","More Info":"Plus d'infos","More Details":"Plus de détails","Details":"Détails","Overview":"Vue d'ensemble","About":"À propos","Cast":"Distribution","Cast & Crew":"Distribution et équipe","Trailers":"Bandes-annonces","Similar Movies":"Films similaires","Similar Shows":"Séries similaires","Episode":"Épisode","Add to My List":"Ajouter à ma liste","In My List":"Dans ma liste","Remove from My List":"Retirer de ma liste","Added to My List":"Ajouté à ma liste","Removed from My List":"Retiré de ma liste","Notifications":"Notifications","Recent Updates":"Dernières nouveautés","Recent updates":"Dernières nouveautés","Request a Title":"Demander un titre","Request a title":"Demander un titre","Support Zorvi":"Soutenir Zorvi","Help Center":"Centre d'aide","Help center":"Centre d'aide","Get the App":"Télécharger l'application","Get the app":"Télécharger l'application","Get TV App":"Télécharger l'application TV","Download":"Télécharger","Download Now":"Télécharger maintenant","Install":"Installer","Install App":"Installer l'application","Feedback":"Avis","Report a problem":"Signaler un problème","Report playback issue":"Signaler un problème de lecture","Playback Issues":"Problèmes de lecture","Save":"Enregistrer","Save settings":"Enregistrer les paramètres","Saved":"Enregistré","Saving…":"Enregistrement…","Settings saved":"Paramètres enregistrés","Cancel":"Annuler","Close":"Fermer","Next":"Suivant","Previous":"Précédent","Done":"Terminé","Submit":"Envoyer","Send":"Envoyer","Try again":"Réessayer","Refresh":"Actualiser","Loading…":"Chargement…","Loading":"Chargement","No results found.":"Aucun résultat trouvé.","No matching titles yet. Try a different filter or category.":"Aucun titre correspondant. Essayez un autre filtre ou une autre catégorie.","No results found. Try a different title.":"Aucun résultat. Essayez un autre titre.","Nothing to show here yet.":"Rien à afficher pour le moment.","Description unavailable.":"Description indisponible.","No recommendations available.":"Aucune recommandation disponible.","Your space":"Votre espace","YOUR SPACE":"VOTRE ESPACE","WELCOME TO YOUR SPACE":"BIENVENUE DANS VOTRE ESPACE","Watch History":"Historique de visionnage","Movies Watched":"Films visionnés","TV Shows Watched":"Séries visionnées","Recently Watched":"Visionnés récemment","Display name":"Nom affiché","Forgot password?":"Mot de passe oublié ?","Remember me":"Rester connecté","Stay logged in":"Rester connecté","Confirm password":"Confirmer le mot de passe","Change account password":"Changer le mot de passe","Automatically play the next episode":"Lire automatiquement l'épisode suivant","Reduce animations":"Réduire les animations","Episode notifications":"Notifications d'épisodes","New episode alerts appear in the Zorvi notification bell. Weekly emails are optional.":"Les alertes des nouveaux épisodes apparaissent dans les notifications Zorvi. Les e-mails hebdomadaires sont facultatifs.","Email me one weekly episode roundup":"M'envoyer un récapitulatif hebdomadaire des épisodes","Email updates are not configured; in-site notifications still work.":"Les e-mails ne sont pas configurés ; les notifications du site fonctionnent.","Could not load notification preferences.":"Impossible de charger les préférences de notification.","Weekly emails enabled.":"E-mails hebdomadaires activés.","Weekly emails disabled.":"E-mails hebdomadaires désactivés.","Security":"Sécurité","Privacy":"Confidentialité","Profile navigation":"Navigation du profil","Appearance Studio":"Studio d'apparence","Customize your Zorvi experience":"Personnalisez votre expérience Zorvi","Theme":"Thème","Layout":"Disposition","Color":"Couleur","Background":"Arrière-plan","Compact":"Compact","Balanced":"Équilibré","Cinematic":"Cinématographique","Gallery":"Galerie","Showcase":"Vitrine","Use default":"Utiliser la valeur par défaut","Reset":"Réinitialiser","Restore defaults":"Restaurer les paramètres par défaut","English":"Anglais","French":"Français","Spanish":"Espagnol","German":"Allemand","Italian":"Italien","Portuguese":"Portugais","Japanese":"Japonais","Korean":"Coréen","Hindi":"Hindi","Arabic":"Arabe","Turkish":"Turc","Dutch":"Néerlandais","Polish":"Polonais","Language preferences":"Préférences linguistiques","Selected language":"Langue sélectionnée","Your language is saved for your account.":"Votre langue est enregistrée pour votre compte.","Movies in French":"Films en français","Popular Movies":"Films populaires","Explore more great stories.":"Découvrez d'autres belles histoires.","Discover what the world is watching.":"Découvrez ce que le monde regarde.","Stories saved just for you.":"Histoires enregistrées pour vous.","A few stories to get you started.":"Quelques histoires pour commencer.","Movies and TV shows":"Films et séries TV","Search again":"Nouvelle recherche","You have not saved anything yet.":"Vous n'avez encore rien enregistré.","No unfinished movies or episodes yet.":"Aucun film ni épisode en cours.","No recorded viewing history yet.":"Aucun historique de visionnage.","Play or Pause":"Lire ou mettre en pause","Choose Source":"Choisir une source","Change Source":"Changer de source","This provider does not expose playback controls to Zorvi. Press Back for Servers.":"Ce fournisseur ne permet pas à Zorvi de contrôler la lecture. Appuyez sur Retour pour choisir un serveur.","Unable to load the catalog. Check your Zorvi server and refresh.":"Impossible de charger le catalogue. Vérifiez la connexion puis actualisez.","EXPLORE THE UNIVERSE":"EXPLOREZ L'UNIVERS","CURATED FOR YOUR NEXT MOVIE NIGHT":"SÉLECTION POUR VOTRE PROCHAINE SOIRÉE CINÉ","YOUR NEXT BINGE":"VOTRE PROCHAINE SÉRIE","SERIES WORTH STARTING":"SÉRIES À DÉCOUVRIR","POPULAR MOVIES":"FILMS POPULAIRES","TRENDING NOW":"TENDANCES DU MOMENT","FEATURE FILMS":"LONGS MÉTRAGES","YOUR COLLECTION":"VOTRE COLLECTION","YOUR NEXT MOVIE NIGHT":"VOTRE PROCHAINE SOIRÉE CINÉ","UPCOMING":"À VENIR","LIVE":"EN DIRECT","WATCH LIVE":"REGARDER EN DIRECT","COUNTRY":"PAYS","Choose country":"Choisir un pays","Change Live TV location":"Changer de pays pour la TV","Or choose another country":"Ou choisir un autre pays","Select a country…":"Choisir un pays…","Picture quality":"Qualité de l'image","Live TV picture quality":"Qualité d'image de la TV","Playback source":"Source de lecture","Choose streaming source":"Choisir une source de diffusion","Channel":"Chaîne","Channels":"Chaînes","TV Guide":"Programme TV","Invite":"Inviter","Invite friends":"Inviter des amis","Leave Room":"Quitter la salle","Host":"Hôte","Join":"Rejoindre","Join Room":"Rejoindre la salle","Connected":"Connecté","You’re all caught up.":"Vous êtes à jour.","Loading your account…":"Chargement de votre compte…"},"de":{"Home":"Startseite","Movies":"Filme","Series":"Serien","My List":"Meine Liste","Live TV":"Live-TV","Donate":"Spenden","Search":"Suchen","Play":"Abspielen","Resume":"Fortsetzen","Resume Watching":"Weiter ansehen","Sign in to sync":"Zur Synchronisierung anmelden","Movie or series title":"Film- oder Serientitel","Space":"Leerzeichen","Delete":"Löschen","Clear":"Leeren","Choose title":"Titel wählen","Change row":"Zeile wechseln","Select":"Auswählen","Back":"Zurück","Your language, your films":"Deine Sprache, deine Filme","Choose the language for titles and menus, the original spoken language you want to browse, and your region.":"Wähle die Sprache für Titel und Menüs, die ursprüngliche Filmsprache und deine Region.","Title and menu language":"Sprache für Titel und Menüs","Browse movies and series originally in":"Filme und Serien im Original auf","Film recommendations for":"Filmempfehlungen für","A streaming provider may offer other audio tracks, but Zorvi cannot create a missing dub.":"Ein Anbieter kann weitere Tonspuren haben, aber Zorvi kann keine fehlende Synchronfassung erstellen.","Save & Continue":"Speichern und fortfahren","Sign out of this TV":"Von diesem TV abmelden","Language & Region":"Sprache und Region","Welcome to Zorvi":"Willkommen bei Zorvi","Search results":"Suchergebnisse","Enter a title to search.":"Gib einen Titel ein.","Searching…":"Suche läuft…","No matching movies or series.":"Keine passenden Filme oder Serien.","Search is unavailable right now. Try again.":"Suche derzeit nicht verfügbar. Versuche es erneut.","Loading titles…":"Titel werden geladen…","No titles are available right now.":"Derzeit sind keine Titel verfügbar.","Just Released":"Neu erschienen","Popular for your region":"Beliebt in deiner Region","Film on Zorvi":"Film bei Zorvi","Series on Zorvi":"Serie bei Zorvi","Movie":"Film","Start Video":"Video starten","Servers":"Server","Retry":"Erneut versuchen","Episodes":"Folgen","Next Episode":"Nächste Folge","Try Next":"Andere Quelle","Skip Intro":"Intro überspringen","Source Controls":"Quellensteuerung","Back to browsing":"Zurück zur Übersicht","Loading video…":"Video wird geladen…","Rewind 10 seconds":"10 Sekunden zurück","Forward 10 seconds":"10 Sekunden vor","Playback position":"Wiedergabeposition","Choose server":"Server wählen","Choosing a video source…":"Videoquelle wird gesucht…","Season":"Staffel","Seasons":"Staffeln","Playback not confirmed. Press Play or Retry.":"Wiedergabe nicht bestätigt. Drücke Abspielen oder Erneut versuchen.","Sign in on TV":"Am TV anmelden","Create account on TV":"Am TV Konto erstellen","Your pairing code updates automatically every five minutes.":"Der Kopplungscode wird alle fünf Minuten automatisch erneuert.","Scan with your phone camera":"Mit der Handykamera scannen","Email address":"E-Mail-Adresse","Password":"Passwort","Sign in":"Anmelden","Create account":"Konto erstellen","Use phone pairing instead":"Stattdessen mit Handy koppeln","Remote: ↑ ↓ ← → move · OK select · Back to phone pairing":"Fernbedienung: ↑ ↓ ← → bewegen · OK wählen · Zurück zur Handy-Kopplung","Sign in or create your Zorvi account here on the TV, or use your phone.":"Melde dich auf dem Fernseher an oder erstelle ein Zorvi-Konto. Alternativ geht es per Handy.","STEP 1 — PHONE OR COMPUTER":"SCHRITT 1 — HANDY ODER COMPUTER","STEP 2 — ENTER THIS CODE ON YOUR PHONE":"SCHRITT 2 — CODE AUF DEM HANDY EINGEBEN","Sign in securely using your Fire TV keyboard. Passwords are sent only to Zorvi over HTTPS, never stored by this screen.":"Sicher mit der Fire-TV-Tastatur anmelden. Dein Passwort geht nur per HTTPS an Zorvi und wird hier nicht gespeichert.","Code refreshes automatically every five minutes.":"Der Kopplungscode wird alle fünf Minuten automatisch erneuert.","Connecting…":"Verbindung wird hergestellt…","Checking your account…":"Konto wird geprüft…","Waiting for your phone to connect…":"Warten auf dein Handy…","More":"Mehr","Profile":"Profil","Settings":"Einstellungen","Language":"Sprache","Site language":"Seitensprache","Appearance":"Darstellung","Sign out":"Abmelden","Sign up":"Registrieren","Watch Together":"Gemeinsam schauen","Notifications":"Benachrichtigungen","Save":"Speichern","Cancel":"Abbrechen","Close":"Schließen","Next":"Weiter","Download":"Herunterladen","Account Settings":"Kontoeinstellungen","Display name":"Anzeigename","Genre":"Genre","Year":"Jahr","Sort by":"Sortieren nach"},"it":{"Movies":"Film","Series":"Serie","My List":"La mia lista","Live TV":"TV in diretta","Donate":"Dona","Search":"Cerca","Play":"Riproduci","Pause":"Pausa","Resume":"Riprendi","Resume Watching":"Continua a guardare","Sign in to sync":"Accedi per sincronizzare","Movie or series title":"Titolo di film o serie","Space":"Spazio","Delete":"Elimina","Clear":"Cancella","Choose title":"Scegli titolo","Change row":"Cambia riga","Select":"Seleziona","Back":"Indietro","Your language, your films":"La tua lingua, i tuoi film","Choose the language for titles and menus, the original spoken language you want to browse, and your region.":"Scegli la lingua di titoli e menu, la lingua originale dei contenuti e la tua regione.","Title and menu language":"Lingua di titoli e menu","Browse movies and series originally in":"Sfoglia film e serie originariamente in","Film recommendations for":"Consigli sui film per","A streaming provider may offer other audio tracks, but Zorvi cannot create a missing dub.":"Il servizio può offrire altre tracce audio, ma Zorvi non può creare un doppiaggio mancante.","Save & Continue":"Salva e continua","Sign out of this TV":"Esci da questo TV","Language & Region":"Lingua e regione","Welcome to Zorvi":"Benvenuto su Zorvi","Search results":"Risultati di ricerca","Enter a title to search.":"Inserisci un titolo da cercare.","Searching…":"Ricerca…","No matching movies or series.":"Nessun film o serie corrispondente.","Search is unavailable right now. Try again.":"Ricerca non disponibile. Riprova.","Loading titles…":"Caricamento titoli…","No titles are available right now.":"Nessun titolo disponibile ora.","Just Released":"Appena usciti","Popular for your region":"Popolari nella tua regione","Film on Zorvi":"Film su Zorvi","Series on Zorvi":"Serie su Zorvi","Movie":"Film","Start Video":"Avvia video","Servers":"Server","Retry":"Riprova","Episodes":"Episodi","Next Episode":"Episodio successivo","Try Next":"Prova un altro","Skip Intro":"Salta introduzione","Source Controls":"Controlli della sorgente","Back to browsing":"Torna alla ricerca","Loading video…":"Caricamento video…","Rewind 10 seconds":"Indietro di 10 secondi","Forward 10 seconds":"Avanti di 10 secondi","Playback position":"Posizione riproduzione","Choose server":"Scegli server","Choosing a video source…":"Ricerca sorgente video…","Season":"Stagione","Seasons":"Stagioni","Playback not confirmed. Press Play or Retry.":"Riproduzione non confermata. Premi Riproduci o Riprova.","Sign in on TV":"Accedi sul TV","Create account on TV":"Crea account sul TV","Your pairing code updates automatically every five minutes.":"Il codice di associazione si aggiorna ogni cinque minuti.","Scan with your phone camera":"Scansiona con la fotocamera del telefono","Email address":"Indirizzo email","Sign in":"Accedi","Create account":"Crea account","Use phone pairing instead":"Associa con il telefono","Remote: ↑ ↓ ← → move · OK select · Back to phone pairing":"Telecomando: ↑ ↓ ← → sposta · OK seleziona · Indietro al telefono","Sign in or create your Zorvi account here on the TV, or use your phone.":"Accedi o crea il tuo account Zorvi sulla TV oppure usa il telefono.","STEP 1 — PHONE OR COMPUTER":"PASSO 1 — TELEFONO O COMPUTER","STEP 2 — ENTER THIS CODE ON YOUR PHONE":"PASSO 2 — INSERISCI QUESTO CODICE SUL TELEFONO","Sign in securely using your Fire TV keyboard. Passwords are sent only to Zorvi over HTTPS, never stored by this screen.":"Accedi in sicurezza con la tastiera Fire TV. La password viene inviata a Zorvi tramite HTTPS e non memorizzata qui.","Code refreshes automatically every five minutes.":"Il codice si rinnova automaticamente ogni cinque minuti.","Connecting…":"Connessione…","Checking your account…":"Verifica dell'account…","Waiting for your phone to connect…":"In attesa del telefono…","More":"Altro","Profile":"Profilo","Settings":"Impostazioni","Language":"Lingua","Site language":"Lingua del sito","Appearance":"Aspetto","Sign out":"Esci","Sign up":"Registrati","Watch Together":"Guarda insieme","Notifications":"Notifiche","Save":"Salva","Cancel":"Annulla","Close":"Chiudi","Next":"Avanti","Download":"Scarica","Account Settings":"Impostazioni account"},"pt":{"Home":"Início","Movies":"Filmes","Series":"Séries","My List":"Minha lista","Live TV":"TV ao vivo","Donate":"Doar","Search":"Buscar","Play":"Reproduzir","Pause":"Pausar","Resume":"Retomar","Resume Watching":"Continuar assistindo","Sign in to sync":"Entrar para sincronizar","Movie or series title":"Título de filme ou série","Space":"Espaço","Delete":"Apagar","Clear":"Limpar","Choose title":"Escolher título","Change row":"Mudar linha","Select":"Selecionar","Back":"Voltar","Your language, your films":"Seu idioma, seus filmes","Choose the language for titles and menus, the original spoken language you want to browse, and your region.":"Escolha o idioma dos títulos e menus, o idioma original dos conteúdos e sua região.","Title and menu language":"Idioma dos títulos e menus","Browse movies and series originally in":"Ver filmes e séries originalmente em","Film recommendations for":"Recomendações de filmes para","A streaming provider may offer other audio tracks, but Zorvi cannot create a missing dub.":"O provedor pode oferecer outras faixas de áudio, mas o Zorvi não pode criar uma dublagem ausente.","Save & Continue":"Salvar e continuar","Sign out of this TV":"Sair desta TV","Language & Region":"Idioma e região","Welcome to Zorvi":"Boas-vindas ao Zorvi","Search results":"Resultados da busca","Enter a title to search.":"Digite um título para buscar.","Searching…":"Buscando…","No matching movies or series.":"Nenhum filme ou série encontrado.","Search is unavailable right now. Try again.":"Busca indisponível. Tente novamente.","Loading titles…":"Carregando títulos…","No titles are available right now.":"Nenhum título disponível agora.","Just Released":"Lançamentos","Popular for your region":"Popular na sua região","Film on Zorvi":"Filme no Zorvi","Series on Zorvi":"Série no Zorvi","Movie":"Filme","Start Video":"Iniciar vídeo","Servers":"Servidores","Retry":"Tentar novamente","Episodes":"Episódios","Next Episode":"Próximo episódio","Try Next":"Tentar outro","Skip Intro":"Pular abertura","Source Controls":"Controles da fonte","Back to browsing":"Voltar ao catálogo","Loading video…":"Carregando vídeo…","Rewind 10 seconds":"Voltar 10 segundos","Forward 10 seconds":"Avançar 10 segundos","Playback position":"Posição de reprodução","Choose server":"Escolher servidor","Choosing a video source…":"Escolhendo fonte de vídeo…","Season":"Temporada","Seasons":"Temporadas","Playback not confirmed. Press Play or Retry.":"Reprodução não confirmada. Aperte Reproduzir ou Tentar novamente.","Sign in on TV":"Entrar na TV","Create account on TV":"Criar conta na TV","Your pairing code updates automatically every five minutes.":"O código de pareamento é atualizado automaticamente a cada cinco minutos.","Scan with your phone camera":"Escaneie com a câmera do celular","Email address":"E-mail","Password":"Senha","Sign in":"Entrar","Create account":"Criar conta","Use phone pairing instead":"Parear pelo celular","Remote: ↑ ↓ ← → move · OK select · Back to phone pairing":"Controle: ↑ ↓ ← → mover · OK selecionar · Voltar ao pareamento","Sign in or create your Zorvi account here on the TV, or use your phone.":"Entre ou crie sua conta Zorvi na TV ou use seu celular.","STEP 1 — PHONE OR COMPUTER":"ETAPA 1 — CELULAR OU COMPUTADOR","STEP 2 — ENTER THIS CODE ON YOUR PHONE":"ETAPA 2 — DIGITE ESTE CÓDIGO NO CELULAR","Sign in securely using your Fire TV keyboard. Passwords are sent only to Zorvi over HTTPS, never stored by this screen.":"Entre com segurança pelo teclado do Fire TV. A senha é enviada ao Zorvi por HTTPS e não fica salva nesta tela.","Code refreshes automatically every five minutes.":"O código é renovado automaticamente a cada cinco minutos.","Connecting…":"Conectando…","Checking your account…":"Verificando sua conta…","Waiting for your phone to connect…":"Aguardando seu celular…","More":"Mais","Profile":"Perfil","Settings":"Configurações","Language":"Idioma","Site language":"Idioma do site","Appearance":"Aparência","Sign out":"Sair","Sign up":"Cadastrar-se","Watch Together":"Assistir juntos","Notifications":"Notificações","Save":"Salvar","Cancel":"Cancelar","Close":"Fechar","Next":"Próximo","Download":"Baixar","Account Settings":"Configurações da conta"},"hi":{"Home":"होम","Movies":"फ़िल्में","Series":"सीरीज़","My List":"मेरी सूची","Live TV":"लाइव टीवी","Donate":"दान करें","Search":"खोजें","Play":"चलाएँ","Pause":"रोकें","Resume":"फिर चलाएँ","Resume Watching":"देखना जारी रखें","Sign in to sync":"सिंक करने के लिए साइन इन करें","Movie or series title":"फ़िल्म या सीरीज़ का नाम","Space":"स्पेस","Delete":"मिटाएँ","Clear":"साफ़ करें","Choose title":"शीर्षक चुनें","Change row":"पंक्ति बदलें","Select":"चुनें","Back":"वापस","Your language, your films":"आपकी भाषा, आपकी फ़िल्में","Choose the language for titles and menus, the original spoken language you want to browse, and your region.":"शीर्षक और मेनू की भाषा, मूल बोली जाने वाली भाषा और अपना क्षेत्र चुनें।","Title and menu language":"शीर्षक और मेनू की भाषा","Browse movies and series originally in":"मूल रूप से इस भाषा की फ़िल्में और सीरीज़ देखें","Film recommendations for":"इस क्षेत्र के लिए फ़िल्म सुझाव","A streaming provider may offer other audio tracks, but Zorvi cannot create a missing dub.":"स्ट्रीमिंग प्रदाता दूसरी ऑडियो ट्रैक दे सकता है, लेकिन Zorvi डबिंग नहीं बना सकता।","Save & Continue":"सहेजें और आगे बढ़ें","Sign out of this TV":"इस टीवी से साइन आउट करें","Language & Region":"भाषा और क्षेत्र","Welcome to Zorvi":"Zorvi में आपका स्वागत है","Search results":"खोज परिणाम","Enter a title to search.":"खोजने के लिए नाम लिखें।","Searching…":"खोज जारी है…","No matching movies or series.":"कोई मेल खाती फ़िल्म या सीरीज़ नहीं मिली।","Search is unavailable right now. Try again.":"खोज उपलब्ध नहीं है। फिर कोशिश करें।","Loading titles…":"शीर्षक लोड हो रहे हैं…","No titles are available right now.":"अभी कोई शीर्षक उपलब्ध नहीं है।","Just Released":"नई रिलीज़","Popular for your region":"आपके क्षेत्र में लोकप्रिय","Film on Zorvi":"Zorvi पर फ़िल्म","Series on Zorvi":"Zorvi पर सीरीज़","Movie":"फ़िल्म","Start Video":"वीडियो शुरू करें","Servers":"सर्वर","Retry":"फिर कोशिश करें","Episodes":"एपिसोड","Next Episode":"अगला एपिसोड","Try Next":"दूसरा आज़माएँ","Skip Intro":"इंट्रो छोड़ें","Source Controls":"स्रोत नियंत्रण","Back to browsing":"ब्राउज़िंग पर वापस","Loading video…":"वीडियो लोड हो रहा है…","Rewind 10 seconds":"10 सेकंड पीछे","Forward 10 seconds":"10 सेकंड आगे","Playback position":"प्लेबैक स्थिति","Choose server":"सर्वर चुनें","Choosing a video source…":"वीडियो स्रोत चुना जा रहा है…","Season":"सीज़न","Seasons":"सीज़न","Playback not confirmed. Press Play or Retry.":"प्लेबैक की पुष्टि नहीं हुई। चलाएँ या फिर कोशिश करें दबाएँ।","Sign in on TV":"टीवी पर साइन इन करें","Create account on TV":"टीवी पर खाता बनाएँ","Your pairing code updates automatically every five minutes.":"पेयरिंग कोड हर पाँच मिनट में अपने-आप बदलता है।","Scan with your phone camera":"फ़ोन के कैमरे से स्कैन करें","Email address":"ईमेल पता","Password":"पासवर्ड","Sign in":"साइन इन","Create account":"खाता बनाएँ","Use phone pairing instead":"फ़ोन से पेयर करें","Remote: ↑ ↓ ← → move · OK select · Back to phone pairing":"रिमोट: ↑ ↓ ← → चलाएँ · OK चुनें · वापस फ़ोन पेयरिंग","Sign in or create your Zorvi account here on the TV, or use your phone.":"टीवी पर अपने Zorvi खाते में साइन इन करें या नया खाता बनाएँ, या फ़ोन का उपयोग करें।","STEP 1 — PHONE OR COMPUTER":"चरण 1 — फ़ोन या कंप्यूटर","STEP 2 — ENTER THIS CODE ON YOUR PHONE":"चरण 2 — फ़ोन पर यह कोड डालें","Sign in securely using your Fire TV keyboard. Passwords are sent only to Zorvi over HTTPS, never stored by this screen.":"Fire TV कीबोर्ड से सुरक्षित साइन इन करें। पासवर्ड HTTPS से Zorvi को भेजा जाता है, इस स्क्रीन पर सहेजा नहीं जाता।","Code refreshes automatically every five minutes.":"कोड हर पाँच मिनट में अपने-आप बदलता है।","Connecting…":"कनेक्ट हो रहा है…","Checking your account…":"खाते की जाँच हो रही है…","Waiting for your phone to connect…":"आपके फ़ोन का इंतज़ार है…","More":"और","Profile":"प्रोफ़ाइल","Settings":"सेटिंग्स","Language":"भाषा","Site language":"साइट की भाषा","Appearance":"दिखावट","Sign out":"साइन आउट","Sign up":"खाता बनाएँ","Watch Together":"साथ में देखें","Notifications":"सूचनाएँ","Save":"सहेजें","Cancel":"रद्द करें","Close":"बंद करें","Next":"अगला","Download":"डाउनलोड"},"ja":{"Home":"ホーム","Movies":"映画","Series":"シリーズ","My List":"マイリスト","Live TV":"ライブTV","Donate":"寄付","Search":"検索","Play":"再生","Pause":"一時停止","Resume":"再開","Resume Watching":"視聴を再開","Sign in to sync":"同期するにはログイン","Movie or series title":"映画またはシリーズ名","Space":"スペース","Delete":"削除","Clear":"クリア","Choose title":"作品を選ぶ","Change row":"行を切り替え","Select":"決定","Back":"戻る","Your language, your films":"あなたの言語で映画を","Choose the language for titles and menus, the original spoken language you want to browse, and your region.":"作品名とメニューの言語、視聴したい原語、地域を選択してください。","Title and menu language":"作品名とメニューの言語","Browse movies and series originally in":"元の音声が次の言語の作品を表示","Film recommendations for":"おすすめの対象地域","A streaming provider may offer other audio tracks, but Zorvi cannot create a missing dub.":"配信元によって音声トラックは異なります。Zorviでは存在しない吹替を追加できません。","Save & Continue":"保存して続行","Sign out of this TV":"このTVからログアウト","Language & Region":"言語と地域","Welcome to Zorvi":"Zorviへようこそ","Search results":"検索結果","Enter a title to search.":"作品名を入力してください。","Searching…":"検索中…","No matching movies or series.":"一致する作品がありません。","Search is unavailable right now. Try again.":"検索できません。再試行してください。","Loading titles…":"作品を読み込み中…","No titles are available right now.":"現在利用可能な作品はありません。","Just Released":"新着","Popular for your region":"地域の人気作品","Film on Zorvi":"Zorviの映画","Series on Zorvi":"Zorviのシリーズ","Movie":"映画","Start Video":"動画を再生","Servers":"サーバー","Retry":"再試行","Episodes":"エピソード","Next Episode":"次のエピソード","Try Next":"別のサーバー","Skip Intro":"イントロをスキップ","Source Controls":"配信元の操作","Back to browsing":"一覧に戻る","Loading video…":"動画を読み込み中…","Rewind 10 seconds":"10秒戻る","Forward 10 seconds":"10秒進む","Playback position":"再生位置","Choose server":"サーバーを選択","Choosing a video source…":"動画ソースを選択中…","Season":"シーズン","Seasons":"シーズン","Playback not confirmed. Press Play or Retry.":"再生を確認できません。再生または再試行を押してください。","Sign in on TV":"TVでログイン","Create account on TV":"TVでアカウント作成","Your pairing code updates automatically every five minutes.":"ペアリングコードは5分ごとに自動更新されます。","Scan with your phone camera":"スマートフォンのカメラでスキャン","Email address":"メールアドレス","Password":"パスワード","Sign in":"ログイン","Create account":"アカウント作成","Use phone pairing instead":"スマホでペアリング","Remote: ↑ ↓ ← → move · OK select · Back to phone pairing":"リモコン: ↑ ↓ ← → 移動 · OK 決定 · 戻る スマホで接続","Sign in or create your Zorvi account here on the TV, or use your phone.":"TVでZorviにログインまたは登録するか、スマホをご利用ください。","STEP 1 — PHONE OR COMPUTER":"手順1 — スマホまたはパソコン","STEP 2 — ENTER THIS CODE ON YOUR PHONE":"手順2 — このコードをスマホに入力","Sign in securely using your Fire TV keyboard. Passwords are sent only to Zorvi over HTTPS, never stored by this screen.":"Fire TVのキーボードで安全にログインできます。パスワードはHTTPSで送信され、この画面には保存されません。","Code refreshes automatically every five minutes.":"コードは5分ごとに自動更新されます。","Connecting…":"接続中…","Checking your account…":"アカウント確認中…","Waiting for your phone to connect…":"スマホからの接続を待機中…","More":"その他","Profile":"プロフィール","Settings":"設定","Language":"言語","Site language":"サイトの言語","Appearance":"外観","Sign out":"ログアウト","Sign up":"新規登録","Watch Together":"一緒に見る","Notifications":"通知","Save":"保存","Cancel":"キャンセル","Close":"閉じる","Next":"次へ","Download":"ダウンロード"},"ko":{"Home":"홈","Movies":"영화","Series":"시리즈","My List":"내 목록","Live TV":"라이브 TV","Donate":"후원","Search":"검색","Play":"재생","Pause":"일시정지","Resume":"다시 재생","Resume Watching":"이어 보기","Sign in to sync":"동기화하려면 로그인","Movie or series title":"영화 또는 시리즈 제목","Space":"공백","Delete":"삭제","Clear":"지우기","Choose title":"작품 선택","Change row":"줄 변경","Select":"선택","Back":"뒤로","Your language, your films":"내 언어로 보는 영화","Choose the language for titles and menus, the original spoken language you want to browse, and your region.":"제목과 메뉴 언어, 원어 콘텐츠 언어와 지역을 선택하세요.","Title and menu language":"제목 및 메뉴 언어","Browse movies and series originally in":"다음 원어의 영화와 시리즈 보기","Film recommendations for":"추천 지역","A streaming provider may offer other audio tracks, but Zorvi cannot create a missing dub.":"스트리밍 제공처에 따라 음성 트랙이 다릅니다. Zorvi는 없는 더빙을 만들 수 없습니다.","Save & Continue":"저장하고 계속","Sign out of this TV":"이 TV에서 로그아웃","Language & Region":"언어 및 지역","Welcome to Zorvi":"Zorvi에 오신 것을 환영합니다","Search results":"검색 결과","Enter a title to search.":"검색할 제목을 입력하세요.","Searching…":"검색 중…","No matching movies or series.":"일치하는 영화나 시리즈가 없습니다.","Search is unavailable right now. Try again.":"검색할 수 없습니다. 다시 시도하세요.","Loading titles…":"작품 불러오는 중…","No titles are available right now.":"현재 이용 가능한 작품이 없습니다.","Just Released":"최신 공개","Popular for your region":"내 지역 인기작","Film on Zorvi":"Zorvi 영화","Series on Zorvi":"Zorvi 시리즈","Movie":"영화","Start Video":"영상 시작","Servers":"서버","Retry":"다시 시도","Episodes":"에피소드","Next Episode":"다음 에피소드","Try Next":"다른 서버 시도","Skip Intro":"인트로 건너뛰기","Source Controls":"소스 제어","Back to browsing":"목록으로 돌아가기","Loading video…":"영상 불러오는 중…","Rewind 10 seconds":"10초 뒤로","Forward 10 seconds":"10초 앞으로","Playback position":"재생 위치","Choose server":"서버 선택","Choosing a video source…":"영상 소스 선택 중…","Season":"시즌","Seasons":"시즌","Playback not confirmed. Press Play or Retry.":"재생을 확인할 수 없습니다. 재생 또는 다시 시도를 누르세요.","Sign in on TV":"TV에서 로그인","Create account on TV":"TV에서 계정 만들기","Your pairing code updates automatically every five minutes.":"페어링 코드는 5분마다 자동으로 갱신됩니다.","Scan with your phone camera":"휴대전화 카메라로 스캔","Email address":"이메일 주소","Password":"비밀번호","Sign in":"로그인","Create account":"계정 만들기","Use phone pairing instead":"휴대전화로 연결","Remote: ↑ ↓ ← → move · OK select · Back to phone pairing":"리모컨: ↑ ↓ ← → 이동 · OK 선택 · 뒤로 휴대전화 연결","Sign in or create your Zorvi account here on the TV, or use your phone.":"TV에서 Zorvi에 로그인하거나 가입하세요. 휴대전화도 사용할 수 있습니다.","STEP 1 — PHONE OR COMPUTER":"1단계 — 휴대전화 또는 컴퓨터","STEP 2 — ENTER THIS CODE ON YOUR PHONE":"2단계 — 휴대전화에 이 코드 입력","Sign in securely using your Fire TV keyboard. Passwords are sent only to Zorvi over HTTPS, never stored by this screen.":"Fire TV 키보드로 안전하게 로그인하세요. 비밀번호는 HTTPS로 전송되며 이 화면에 저장되지 않습니다.","Code refreshes automatically every five minutes.":"코드는 5분마다 자동 갱신됩니다.","Connecting…":"연결 중…","Checking your account…":"계정 확인 중…","Waiting for your phone to connect…":"휴대전화 연결 대기 중…","More":"더보기","Profile":"프로필","Settings":"설정","Language":"언어","Site language":"사이트 언어","Appearance":"화면 꾸미기","Sign out":"로그아웃","Sign up":"회원가입","Watch Together":"함께 보기","Notifications":"알림","Save":"저장","Cancel":"취소","Close":"닫기","Next":"다음","Download":"다운로드"},"ar":{"Home":"الرئيسية","Movies":"أفلام","Series":"مسلسلات","My List":"قائمتي","Live TV":"تلفزيون مباشر","Donate":"تبرع","Search":"بحث","Play":"تشغيل","Pause":"إيقاف مؤقت","Resume":"استئناف","Resume Watching":"متابعة المشاهدة","Sign in to sync":"سجّل الدخول للمزامنة","Movie or series title":"عنوان فيلم أو مسلسل","Space":"مسافة","Delete":"حذف","Clear":"مسح","Choose title":"اختر العنوان","Change row":"غيّر الصف","Select":"اختيار","Back":"رجوع","Your language, your films":"لغتك وأفلامك","Choose the language for titles and menus, the original spoken language you want to browse, and your region.":"اختر لغة العناوين والقوائم ولغة الأعمال الأصلية والمنطقة.","Title and menu language":"لغة العناوين والقوائم","Browse movies and series originally in":"عرض أفلام ومسلسلات بلغتها الأصلية","Film recommendations for":"توصيات الأفلام لمنطقة","A streaming provider may offer other audio tracks, but Zorvi cannot create a missing dub.":"قد يوفّر المصدر مسارات صوت أخرى، لكن Zorvi لا يستطيع إنشاء دبلجة غير متاحة.","Save & Continue":"حفظ ومتابعة","Sign out of this TV":"تسجيل الخروج من هذا التلفاز","Language & Region":"اللغة والمنطقة","Welcome to Zorvi":"مرحبًا بك في Zorvi","Search results":"نتائج البحث","Enter a title to search.":"اكتب عنوانًا للبحث.","Searching…":"جارٍ البحث…","No matching movies or series.":"لا توجد أفلام أو مسلسلات مطابقة.","Search is unavailable right now. Try again.":"البحث غير متاح الآن. حاول مجددًا.","Loading titles…":"جارٍ تحميل العناوين…","No titles are available right now.":"لا توجد عناوين متاحة الآن.","Just Released":"إصدارات حديثة","Popular for your region":"الأكثر رواجًا في منطقتك","Film on Zorvi":"فيلم على Zorvi","Series on Zorvi":"مسلسل على Zorvi","Movie":"فيلم","Start Video":"بدء الفيديو","Servers":"خوادم","Retry":"إعادة المحاولة","Episodes":"حلقات","Next Episode":"الحلقة التالية","Try Next":"جرّب غيره","Skip Intro":"تخطي المقدمة","Source Controls":"التحكم بالمصدر","Back to browsing":"العودة للتصفح","Loading video…":"جارٍ تحميل الفيديو…","Rewind 10 seconds":"تراجع 10 ثوانٍ","Forward 10 seconds":"تقدم 10 ثوانٍ","Playback position":"موضع التشغيل","Choose server":"اختر خادمًا","Choosing a video source…":"جارٍ اختيار مصدر الفيديو…","Season":"موسم","Seasons":"مواسم","Playback not confirmed. Press Play or Retry.":"تعذر تأكيد التشغيل. اضغط تشغيل أو إعادة المحاولة.","Sign in on TV":"تسجيل الدخول على التلفاز","Create account on TV":"إنشاء حساب على التلفاز","Your pairing code updates automatically every five minutes.":"يتم تحديث رمز الربط تلقائيًا كل خمس دقائق.","Scan with your phone camera":"امسح بالكاميرا على هاتفك","Email address":"البريد الإلكتروني","Password":"كلمة المرور","Sign in":"تسجيل الدخول","Create account":"إنشاء حساب","Use phone pairing instead":"الربط باستخدام الهاتف","Remote: ↑ ↓ ← → move · OK select · Back to phone pairing":"الريموت: ↑ ↓ ← → تحريك · OK اختيار · رجوع للربط بالهاتف","Sign in or create your Zorvi account here on the TV, or use your phone.":"سجل الدخول إلى حساب Zorvi أو أنشئ حسابًا على التلفاز، أو استخدم الهاتف.","STEP 1 — PHONE OR COMPUTER":"الخطوة 1 — هاتف أو حاسوب","STEP 2 — ENTER THIS CODE ON YOUR PHONE":"الخطوة 2 — أدخل هذا الرمز على هاتفك","Sign in securely using your Fire TV keyboard. Passwords are sent only to Zorvi over HTTPS, never stored by this screen.":"سجل الدخول بأمان بلوحة مفاتيح Fire TV. تُرسل كلمات المرور عبر HTTPS ولا تُخزن على هذه الشاشة.","Code refreshes automatically every five minutes.":"يتجدد الرمز تلقائيًا كل خمس دقائق.","Connecting…":"جارٍ الاتصال…","Checking your account…":"جارٍ فحص حسابك…","Waiting for your phone to connect…":"بانتظار اتصال الهاتف…","More":"المزيد","Profile":"الملف الشخصي","Settings":"الإعدادات","Language":"اللغة","Site language":"لغة الموقع","Appearance":"المظهر","Sign out":"تسجيل الخروج","Sign up":"إنشاء حساب","Watch Together":"المشاهدة معًا","Notifications":"الإشعارات","Save":"حفظ","Cancel":"إلغاء","Close":"إغلاق","Next":"التالي","Download":"تنزيل"},"tr":{"Home":"Ana sayfa","Movies":"Filmler","Series":"Diziler","My List":"Listem","Live TV":"Canlı TV","Donate":"Bağış yap","Search":"Ara","Play":"Oynat","Pause":"Duraklat","Resume":"Sürdür","Resume Watching":"İzlemeye devam et","Sign in to sync":"Eşitlemek için giriş yap","Movie or series title":"Film veya dizi adı","Space":"Boşluk","Delete":"Sil","Clear":"Temizle","Choose title":"Yapım seç","Change row":"Satır değiştir","Select":"Seç","Back":"Geri","Your language, your films":"Diliniz, filmleriniz","Choose the language for titles and menus, the original spoken language you want to browse, and your region.":"Başlık ve menü dilini, orijinal konuşma dilini ve bölgenizi seçin.","Title and menu language":"Başlık ve menü dili","Browse movies and series originally in":"Orijinal dili şu olan filmleri ve dizileri göster","Film recommendations for":"Film önerileri için bölge","A streaming provider may offer other audio tracks, but Zorvi cannot create a missing dub.":"Yayıncı farklı ses seçenekleri sunabilir, ancak Zorvi eksik dublajı oluşturamaz.","Save & Continue":"Kaydet ve devam et","Sign out of this TV":"Bu TV'den çıkış yap","Language & Region":"Dil ve bölge","Welcome to Zorvi":"Zorvi'ye hoş geldiniz","Search results":"Arama sonuçları","Enter a title to search.":"Aramak için bir başlık girin.","Searching…":"Aranıyor…","No matching movies or series.":"Eşleşen film veya dizi yok.","Search is unavailable right now. Try again.":"Arama kullanılamıyor. Tekrar deneyin.","Loading titles…":"Yapımlar yükleniyor…","No titles are available right now.":"Şu anda yapım bulunmuyor.","Just Released":"Yeni çıkanlar","Popular for your region":"Bölgenizde popüler","Film on Zorvi":"Zorvi'de film","Series on Zorvi":"Zorvi'de dizi","Movie":"Film","Start Video":"Videoyu başlat","Servers":"Sunucular","Retry":"Yeniden dene","Episodes":"Bölümler","Next Episode":"Sonraki bölüm","Try Next":"Başkasını dene","Skip Intro":"Girişi atla","Source Controls":"Kaynak kontrolleri","Back to browsing":"Kataloğa dön","Loading video…":"Video yükleniyor…","Rewind 10 seconds":"10 saniye geri","Forward 10 seconds":"10 saniye ileri","Playback position":"Oynatma konumu","Choose server":"Sunucu seç","Choosing a video source…":"Video kaynağı seçiliyor…","Season":"Sezon","Seasons":"Sezonlar","Playback not confirmed. Press Play or Retry.":"Oynatma doğrulanamadı. Oynat veya Yeniden dene seçin.","Sign in on TV":"TV'de oturum aç","Create account on TV":"TV'de hesap oluştur","Your pairing code updates automatically every five minutes.":"Eşleştirme kodu her beş dakikada bir otomatik yenilenir.","Scan with your phone camera":"Telefon kamerasıyla tarayın","Email address":"E-posta adresi","Password":"Şifre","Sign in":"Giriş yap","Create account":"Hesap oluştur","Use phone pairing instead":"Telefonla eşleştir","Remote: ↑ ↓ ← → move · OK select · Back to phone pairing":"Kumanda: ↑ ↓ ← → gezin · OK seç · Geri telefonla eşleştirme","Sign in or create your Zorvi account here on the TV, or use your phone.":"TV'den Zorvi hesabına giriş yapın veya hesap oluşturun ya da telefonunuzu kullanın.","STEP 1 — PHONE OR COMPUTER":"1. ADIM — TELEFON VEYA BİLGİSAYAR","STEP 2 — ENTER THIS CODE ON YOUR PHONE":"2. ADIM — KODU TELEFONA GİRİN","Sign in securely using your Fire TV keyboard. Passwords are sent only to Zorvi over HTTPS, never stored by this screen.":"Fire TV klavyesiyle güvenle giriş yapın. Parolalar yalnızca HTTPS ile Zorvi'ye gönderilir, bu ekranda saklanmaz.","Code refreshes automatically every five minutes.":"Kod her beş dakikada bir otomatik yenilenir.","Connecting…":"Bağlanıyor…","Checking your account…":"Hesabın kontrol ediliyor…","Waiting for your phone to connect…":"Telefon bağlantısı bekleniyor…","More":"Daha fazla","Profile":"Profil","Settings":"Ayarlar","Language":"Dil","Site language":"Site dili","Appearance":"Görünüm","Sign out":"Çıkış yap","Sign up":"Kaydol","Watch Together":"Birlikte izle","Notifications":"Bildirimler","Save":"Kaydet","Cancel":"İptal","Close":"Kapat","Next":"İleri","Download":"İndir"},"nl":{"Home":"Start","Movies":"Films","My List":"Mijn lijst","Live TV":"Live tv","Donate":"Doneren","Search":"Zoeken","Play":"Afspelen","Pause":"Pauzeren","Resume":"Hervatten","Resume Watching":"Verder kijken","Sign in to sync":"Aanmelden om te synchroniseren","Movie or series title":"Film- of serietitel","Space":"Spatie","Delete":"Verwijderen","Clear":"Wissen","Choose title":"Titel kiezen","Change row":"Rij wisselen","Select":"Selecteren","Back":"Terug","Your language, your films":"Jouw taal, jouw films","Choose the language for titles and menus, the original spoken language you want to browse, and your region.":"Kies de taal van titels en menu's, de oorspronkelijke gesproken taal en je regio.","Title and menu language":"Taal van titels en menu's","Browse movies and series originally in":"Films en series oorspronkelijk in","Film recommendations for":"Filmaanbevelingen voor","A streaming provider may offer other audio tracks, but Zorvi cannot create a missing dub.":"Een aanbieder kan andere audiotracks hebben, maar Zorvi kan geen ontbrekende nasynchronisatie maken.","Save & Continue":"Opslaan en doorgaan","Sign out of this TV":"Afmelden op deze tv","Language & Region":"Taal en regio","Welcome to Zorvi":"Welkom bij Zorvi","Search results":"Zoekresultaten","Enter a title to search.":"Voer een titel in om te zoeken.","Searching…":"Zoeken…","No matching movies or series.":"Geen overeenkomende films of series.","Search is unavailable right now. Try again.":"Zoeken is niet beschikbaar. Probeer opnieuw.","Loading titles…":"Titels laden…","No titles are available right now.":"Momenteel geen titels beschikbaar.","Just Released":"Net verschenen","Popular for your region":"Populair in jouw regio","Film on Zorvi":"Film op Zorvi","Series on Zorvi":"Serie op Zorvi","Movie":"Film","Start Video":"Video starten","Retry":"Opnieuw","Episodes":"Afleveringen","Next Episode":"Volgende aflevering","Try Next":"Ander proberen","Skip Intro":"Intro overslaan","Source Controls":"Bronbediening","Back to browsing":"Terug naar bladeren","Loading video…":"Video laden…","Rewind 10 seconds":"10 seconden terug","Forward 10 seconds":"10 seconden vooruit","Playback position":"Afspeelpositie","Choose server":"Server kiezen","Choosing a video source…":"Videobron wordt gekozen…","Season":"Seizoen","Seasons":"Seizoenen","Playback not confirmed. Press Play or Retry.":"Afspelen niet bevestigd. Druk op Afspelen of Opnieuw.","Sign in on TV":"Aanmelden op tv","Create account on TV":"Account maken op tv","Your pairing code updates automatically every five minutes.":"De koppelcode wordt elke vijf minuten automatisch vernieuwd.","Scan with your phone camera":"Scan met de camera van je telefoon","Email address":"E-mailadres","Password":"Wachtwoord","Sign in":"Aanmelden","Create account":"Account maken","Use phone pairing instead":"Koppelen met telefoon","Remote: ↑ ↓ ← → move · OK select · Back to phone pairing":"Afstandsbediening: ↑ ↓ ← → bewegen · OK kiezen · Terug naar koppelen","Sign in or create your Zorvi account here on the TV, or use your phone.":"Meld je aan of maak een Zorvi-account op de tv aan, of gebruik je telefoon.","STEP 1 — PHONE OR COMPUTER":"STAP 1 — TELEFOON OF COMPUTER","STEP 2 — ENTER THIS CODE ON YOUR PHONE":"STAP 2 — VUL DEZE CODE IN OP JE TELEFOON","Sign in securely using your Fire TV keyboard. Passwords are sent only to Zorvi over HTTPS, never stored by this screen.":"Meld je veilig aan met het Fire TV-toetsenbord. Wachtwoorden gaan alleen via HTTPS naar Zorvi en worden hier niet opgeslagen.","Code refreshes automatically every five minutes.":"De code wordt elke vijf minuten automatisch vernieuwd.","Connecting…":"Verbinden…","Checking your account…":"Je account controleren…","Waiting for your phone to connect…":"Wachten op je telefoon…","More":"Meer","Profile":"Profiel","Settings":"Instellingen","Language":"Taal","Site language":"Sitetaal","Appearance":"Uiterlijk","Sign out":"Afmelden","Sign up":"Registreren","Watch Together":"Samen kijken","Notifications":"Meldingen","Save":"Opslaan","Cancel":"Annuleren","Close":"Sluiten","Next":"Volgende","Download":"Downloaden"},"pl":{"Home":"Strona główna","Movies":"Filmy","Series":"Seriale","My List":"Moja lista","Live TV":"Telewizja na żywo","Donate":"Wesprzyj","Search":"Szukaj","Play":"Odtwórz","Pause":"Pauza","Resume":"Wznów","Resume Watching":"Kontynuuj oglądanie","Sign in to sync":"Zaloguj się, aby synchronizować","Movie or series title":"Tytuł filmu lub serialu","Space":"Spacja","Delete":"Usuń","Clear":"Wyczyść","Choose title":"Wybierz tytuł","Change row":"Zmień wiersz","Select":"Wybierz","Back":"Wstecz","Your language, your films":"Twój język, twoje filmy","Choose the language for titles and menus, the original spoken language you want to browse, and your region.":"Wybierz język tytułów i menu, oryginalny język treści oraz region.","Title and menu language":"Język tytułów i menu","Browse movies and series originally in":"Przeglądaj filmy i seriale oryginalnie w języku","Film recommendations for":"Rekomendacje filmowe dla","A streaming provider may offer other audio tracks, but Zorvi cannot create a missing dub.":"Dostawca może oferować inne ścieżki audio, ale Zorvi nie może stworzyć brakującego dubbingu.","Save & Continue":"Zapisz i kontynuuj","Sign out of this TV":"Wyloguj się z tego TV","Language & Region":"Język i region","Welcome to Zorvi":"Witaj w Zorvi","Search results":"Wyniki wyszukiwania","Enter a title to search.":"Wpisz tytuł do wyszukania.","Searching…":"Wyszukiwanie…","No matching movies or series.":"Brak pasujących filmów lub seriali.","Search is unavailable right now. Try again.":"Wyszukiwanie jest niedostępne. Spróbuj ponownie.","Loading titles…":"Wczytywanie tytułów…","No titles are available right now.":"Brak dostępnych tytułów.","Just Released":"Nowości","Popular for your region":"Popularne w twoim regionie","Film on Zorvi":"Film na Zorvi","Series on Zorvi":"Serial na Zorvi","Movie":"Film","Start Video":"Uruchom wideo","Servers":"Serwery","Retry":"Ponów","Episodes":"Odcinki","Next Episode":"Następny odcinek","Try Next":"Spróbuj innego","Skip Intro":"Pomiń intro","Source Controls":"Sterowanie źródłem","Back to browsing":"Wróć do przeglądania","Loading video…":"Wczytywanie wideo…","Rewind 10 seconds":"Cofnij o 10 sekund","Forward 10 seconds":"Przewiń o 10 sekund","Playback position":"Pozycja odtwarzania","Choose server":"Wybierz serwer","Choosing a video source…":"Wybieranie źródła wideo…","Season":"Sezon","Seasons":"Sezony","Playback not confirmed. Press Play or Retry.":"Nie potwierdzono odtwarzania. Naciśnij Odtwórz lub Ponów.","Sign in on TV":"Zaloguj na TV","Create account on TV":"Utwórz konto na TV","Your pairing code updates automatically every five minutes.":"Kod parowania odnawia się automatycznie co pięć minut.","Scan with your phone camera":"Zeskanuj aparatem telefonu","Email address":"Adres e-mail","Password":"Hasło","Sign in":"Zaloguj się","Create account":"Utwórz konto","Use phone pairing instead":"Paruj przez telefon","Remote: ↑ ↓ ← → move · OK select · Back to phone pairing":"Pilot: ↑ ↓ ← → poruszaj · OK wybierz · Wstecz do parowania","Sign in or create your Zorvi account here on the TV, or use your phone.":"Zaloguj się lub utwórz konto Zorvi na TV albo użyj telefonu.","STEP 1 — PHONE OR COMPUTER":"KROK 1 — TELEFON LUB KOMPUTER","STEP 2 — ENTER THIS CODE ON YOUR PHONE":"KROK 2 — WPISZ KOD NA TELEFONIE","Sign in securely using your Fire TV keyboard. Passwords are sent only to Zorvi over HTTPS, never stored by this screen.":"Zaloguj się bezpiecznie klawiaturą Fire TV. Hasło jest przesyłane do Zorvi przez HTTPS i nie jest tu zapisywane.","Code refreshes automatically every five minutes.":"Kod odnawia się automatycznie co pięć minut.","Connecting…":"Łączenie…","Checking your account…":"Sprawdzanie konta…","Waiting for your phone to connect…":"Oczekiwanie na telefon…","More":"Więcej","Profile":"Profil","Settings":"Ustawienia","Language":"Język","Site language":"Język witryny","Appearance":"Wygląd","Sign out":"Wyloguj się","Sign up":"Zarejestruj się","Watch Together":"Oglądaj razem","Notifications":"Powiadomienia","Save":"Zapisz","Cancel":"Anuluj","Close":"Zamknij","Next":"Dalej","Download":"Pobierz"}};
  const options = [['en','English','EN','en-US'],['es','Español','ES','es-ES'],
    ['fr','Français','FR','fr-FR'],['de','Deutsch','DE','de-DE'],
    ['it','Italiano','IT','it-IT'],['pt','Português','PT','pt-BR'],
    ['hi','हिन्दी','HI','hi-IN'],['ja','日本語','JA','ja-JP'],
    ['ko','한국어','KO','ko-KR'],['ar','العربية','AR','ar-SA'],
    ['tr','Türkçe','TR','tr-TR'],['nl','Nederlands','NL','nl-NL'],
    ['pl','Polski','PL','pl-PL']];
  const byCode = Object.fromEntries(options.map(x=>[x[0],x]));
  // V2 deliberately does not import TV or legacy test language choices. They
  // were never explicit consent for translating the whole website.
  const siteKey = 'zorvi:site-language-v2';
  const consentKey = 'zorvi:site-language-chosen-v2';
  const tvKey = 'zorvi:tv:preferences-v1';
  // Never translate movie/user titles, episodes, user messages, or rich player markup.
  const skip = 'script,style,svg,math,pre,code,textarea,[contenteditable],.poster-name,.poster-caption .poster-name,.tv-card-info strong,#detailTitle,#heroTitle,.tv-title,.tv-card-info,.media-card h3,.zwlt-channel-name,.zpv-screen,.zpv-status,.tv-description,.tv-description-text,[data-i18n-skip]';
  const originalText = new WeakMap();
  const originalAttr = new WeakMap();
  let current='en', ready=false, queued=false, ignoreObserver=false, userChanged=false, userId=null;
  let explicitlyChosen=false;
  try {
    explicitlyChosen=localStorage.getItem(consentKey)==='yes';
    const saved=localStorage.getItem(siteKey);
    current=explicitlyChosen && byCode[saved] ? saved : 'en';
  } catch {}
  // A visitor stays in English until they choose a website language.
  document.documentElement.lang=current;
  const convert = value => {
    if (typeof value !== 'string' || current==='en') return value;
    const lead=value.match(/^\s*/)?.[0]||'', tail=value.match(/\s*$/)?.[0]||'';
    const raw=value.trim();
    if (!raw || raw.length>260) return value;
    const dict=packs[current]||{};
    let text=dict[raw];
    if(!text && raw===raw.toUpperCase() && /[A-Z]{3,}/.test(raw)){
      const sentence=raw.charAt(0)+raw.slice(1).toLowerCase();
      text=dict[sentence]||dict[sentence.replace(/\b\w/g,x=>x.toUpperCase())];
      if(text)text=text.toLocaleUpperCase(current);
    }
    if(!text) return value;
    return lead+text+tail;
  };
  const translation=(english,parameters={}) => {
    let translated=convert(String(english));
    for(const [key,value]of Object.entries(parameters))translated=translated.replaceAll('{'+key+'}',String(value));
    return translated;
  };
  function hidden(node) {return Boolean(node.parentElement?.closest(skip));}
  function translateText(node) {
    if(!node || node.nodeType!==3 || hidden(node))return;
    const prev=originalText.get(node);
    const expected=prev===undefined?undefined:convert(prev);
    if(prev!==undefined && (node.nodeValue===expected || node.nodeValue===prev)) {
      if(node.nodeValue!==expected)node.nodeValue=expected;
      return;
    }
    const source=node.nodeValue;
    originalText.set(node,source);
    const out=convert(source);
    if(out!==source)node.nodeValue=out;
  }
  const allowedAttrs=['placeholder','aria-label','title'];
  function translateElement(el) {
    if(!el || el.nodeType!==1 || el.matches(skip) || el.closest(skip))return;
    const old=originalAttr.get(el)||{};
    let updated=false;
    for(const name of allowedAttrs) {
      if(!el.hasAttribute(name))continue;
      const now=el.getAttribute(name);
      const prev=old[name];
      const expected=prev===undefined?undefined:convert(prev);
      const orig=prev!==undefined&&(now===expected||now===prev)?prev:now;
      if(old[name]!==orig){old[name]=orig;updated=true;}
      const next=convert(orig);
      if(now!==next)el.setAttribute(name,next);
    }
    if(updated)originalAttr.set(el,old);
  }
  function walk(root) {
    if(!root)return;
    if(root.nodeType===3){translateText(root);return;}
    if(root.nodeType!==1 && root.nodeType!==9 && root.nodeType!==11)return;
    if(root.nodeType===1)translateElement(root);
    if(root.nodeType===1 && (root.matches(skip)||root.closest(skip)))return;
    const iter=document.createTreeWalker(root,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT);
    let node;
    while((node=iter.nextNode())) {
      if(node.nodeType===3)translateText(node);
      else translateElement(node);
    }
  }
  function syncTV(localCode) {
    try {
      const value=JSON.parse(localStorage.getItem(tvKey)||'null');
      if(value && typeof value==='object' && byCode[localCode]) {
        localStorage.setItem(tvKey,JSON.stringify({...value,language:localCode}));
      }
    }catch{}
    window.ZorviTVLocale?.apply(localCode);
  }
  const originalFetch=window.fetch.bind(window);
  const metadataApi=/^\/api\/(?:(?:trending|movies|series|anime|search|collections|just-released|coming-soon)(?:\/|$)|(?:media|browse)\/)/;
  window.fetch=(input,init)=> {
    if(current==='en' || !(typeof input==='string'||input instanceof URL) ||
       init?.method&&String(init.method).toUpperCase()!=='GET')return originalFetch(input,init);
    try{
      const url=new URL(String(input),location.href);
      if(url.origin===location.origin && metadataApi.test(url.pathname)) {
        url.searchParams.set('ui_language',byCode[current][3]);
        return originalFetch(url.toString(),init);
      }
    }catch{}
    return originalFetch(input,init);
  };
  async function persistAccount(code) {
    if(!userId)return false;
    try{
      const response=await originalFetch('/api/profile/language',{method:'PUT',credentials:'same-origin',
        keepalive:true,headers:{'Content-Type':'application/json'},
        body:JSON.stringify({language:code})});
      return response.ok;
    }catch {return false;}
  }
  function apply(code,{save=true,refresh=false,fromAccount=false,persist=true}={}) {
    if(!byCode[code])return;
    const changed=code!==current;
    current=code;
    document.documentElement.lang=code;
    if(save){try{localStorage.setItem(siteKey,code);localStorage.setItem(consentKey,'yes');explicitlyChosen=true;}catch{}}
    if(save && !fromAccount)userChanged=true;
    syncTV(code);
    if(ready) {
      ignoreObserver=true;
      walk(document.body);
      ignoreObserver=false;
      const select=document.getElementById('zSiteLangSelect');
      if(select) select.value=code;
      const profileSelect=document.getElementById('zProfileLanguageSelect');
      if(profileSelect)profileSelect.value=code;
      const label=document.getElementById('zSiteLangButton');
      if(label) label.querySelector('.zlang-code').textContent=byCode[code][2];
      document.dispatchEvent(new CustomEvent('zorvi:language-change',{detail:{language:code}}));
    }
    if(save&&!fromAccount&&persist)void persistAccount(code);
    if(refresh && changed)location.reload();
  }
  function mountProfileLanguage() {
    const pane=document.getElementById('zuiAccountPane');
    if(!pane || pane.querySelector('#zProfileLanguage') || !pane.querySelector('.settings-form'))return;
    const card=document.createElement('section');
    card.id='zProfileLanguage';
    card.className='settings-form glass';
    card.style.marginTop='18px';
    const title=document.createElement('h3');
    title.textContent=translation('Site language');
    title.style.margin='0';
    const label=document.createElement('label');
    label.textContent=translation('Choose your language');
    label.htmlFor='zProfileLanguageSelect';
    const select=document.createElement('select');
    select.id='zProfileLanguageSelect';
    select.style.cssText='width:100%;max-width:320px;min-height:46px;padding:12px;border:1px solid rgba(214,171,255,.5);border-radius:12px;background:#1f1732;color:#fff;font:inherit';
    for(const [code,name]of options)select.append(new Option(name,code));
    select.value=current;
    select.addEventListener('change',()=>apply(select.value,{save:true,refresh:true}));
    const desc=document.createElement('p');desc.className='muted';
    desc.textContent=current==='fr'
      ? 'Change la langue des menus et du contenu disponible. Vos préférences sont enregistrées pour votre compte.'
      : 'Changes Zorvi menus and available translated content. Your choice is saved to your account.';
    card.append(title,label,select,desc);
    pane.insertBefore(card,pane.firstChild);
  }

  function mountSelector() {
    if(document.getElementById('zSiteLangButton'))return;
    const onTV=document.documentElement.classList.contains('zorvi-tv');
    if(onTV)return; // First-run TV setup remains available, without a header language button.
    const style=document.createElement('style');
    style.textContent=`
      .zlang-control{position:fixed;left:max(14px,env(safe-area-inset-left));bottom:calc(18px + env(safe-area-inset-bottom));z-index:2147483600;font-family:'DM Sans',system-ui,sans-serif;color:#f7edff}
      .zlang-trigger{display:flex;align-items:center;gap:9px;min-height:44px;padding:9px 14px;border-radius:999px;background:#241632;border:1px solid #c0a0df;color:#f4e5ff;box-shadow:0 9px 30px rgba(0,0,0,.6);cursor:pointer;font:700 13px/1.2 'DM Sans',system-ui,sans-serif}
      .zlang-trigger:hover,.zlang-trigger:focus-visible{border-color:#fff;outline:2px solid #c9a2ff;outline-offset:2px}
      .zlang-trigger svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.8;flex:none}
      .zlang-code{padding:3px 5px;border-radius:5px;background:rgba(195,151,250,.22);font-weight:800}
      .zlang-panel{position:absolute;left:0;bottom:54px;width:min(332px,calc(100vw - 26px));padding:18px;border:1px solid rgba(215,188,255,.5);border-radius:18px;background:linear-gradient(160deg,#251b35,#141021);box-shadow:0 24px 65px rgba(0,0,0,.76)}
      .zlang-panel[hidden]{display:none!important}
      .zlang-panel label{display:block;font-size:14px;font-weight:700;margin-bottom:10px;color:#f6edff}
      .zlang-panel select,.zlang-welcome select{width:100%;min-height:48px;border:1px solid #bb94dc;background:#30213f;border-radius:10px;color:#fff;padding:9px 13px;font:600 15px 'DM Sans',system-ui,sans-serif}
      .zlang-panel :is(select,button):focus-visible,.zlang-welcome :is(select,button):focus-visible{outline:2px solid #edc9ff;outline-offset:3px}
      .zlang-panel p{font-size:12px;line-height:1.55;color:#cebbda;margin:11px 0}
      .zlang-confirm,.zlang-welcome .zlang-primary{display:block;min-height:42px;width:100%;margin-top:13px;padding:10px 16px;border:1px solid #d7b6ff;border-radius:11px;background:#a877e4;color:#180a2d;font-weight:800;cursor:pointer}
      .zlang-control.zlang-tv{position:relative;left:auto;bottom:auto;margin-left:5px;z-index:2147483600}
      html.zorvi-tv .tv-tools .zlang-trigger{min-height:40px;border:1px solid #c0a0df;background:#241632;color:#f4e5ff;padding:8px 11px;border-radius:999px;font:750 12px 'DM Sans',system-ui,sans-serif}
      html.zorvi-tv .tv-tools .zlang-trigger:focus-visible{outline:3px solid white;outline-offset:2px}
      .zlang-tv .zlang-panel{left:auto;right:0;bottom:auto;top:56px}
      .zlang-welcome-backdrop{position:fixed;inset:0;display:grid;place-items:center;padding:24px;z-index:2147483644;background:rgba(4,3,12,.82);backdrop-filter:blur(11px)}
      .zlang-welcome-backdrop[hidden]{display:none!important}
      .zlang-welcome{box-sizing:border-box;width:min(490px,100%);border:1px solid rgba(222,187,255,.55);border-radius:25px;padding:30px;background:radial-gradient(circle at 100% 0%,rgba(129,64,196,.3),transparent 52%),linear-gradient(155deg,#231932,#120e1e);color:#fff;box-shadow:0 30px 90px rgba(0,0,0,.75);font-family:'DM Sans',system-ui,sans-serif}
      .zlang-welcome .zlang-eyebrow{color:#ddb9ff;font-weight:800;letter-spacing:.18em;font-size:11px;margin:0 0 18px}
      .zlang-welcome h2{font:800 clamp(24px,5vw,32px)/1.16 'Outfit',system-ui,sans-serif;margin:0 0 10px}
      .zlang-welcome p{color:#d4c4e6;font-size:14px;line-height:1.55;margin:0 0 20px}
      .zlang-welcome label{display:block;font-weight:700;font-size:13px;margin-bottom:9px}
      .zlang-welcome .zlang-secondary{display:block;width:100%;min-height:40px;padding:9px 12px;margin-top:8px;border:0;background:transparent;color:#d9c6ed;font:650 13px 'DM Sans',system-ui,sans-serif;cursor:pointer}
      @media(max-width:750px){.zlang-control{bottom:calc(83px + env(safe-area-inset-bottom))}.zlang-welcome{padding:24px}.zlang-trigger{min-height:43px}}
      @media(prefers-reduced-motion:reduce){.zlang-control *,.zlang-welcome *{transition:none!important}}
    `;
    document.head.append(style);
    const wrapper=document.createElement('div');
    wrapper.className='zlang-control'+(onTV?' zlang-tv':'');
    wrapper.setAttribute('data-i18n-skip','');
    const trigger=document.createElement('button');
    trigger.className='zlang-trigger';
    trigger.id='zSiteLangButton';
    trigger.type='button';
    trigger.setAttribute('aria-haspopup','dialog');
    trigger.setAttribute('aria-expanded','false');
    trigger.setAttribute('aria-label','Change site language');
    trigger.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 4 3 14 0 18M12 3c-3 4-3 14 0 18"/></svg><span class="zlang-label">Language</span><span class="zlang-code"></span>';
    trigger.querySelector('.zlang-code').textContent=byCode[current][2];
    const panel=document.createElement('div');
    panel.className='zlang-panel';
    panel.hidden=true;
    panel.setAttribute('role','dialog');
    panel.setAttribute('aria-label','Change site language');
    const title=document.createElement('label');
    title.htmlFor='zSiteLangSelect';
    title.textContent='Choose your language';
    const select=document.createElement('select');
    select.id='zSiteLangSelect';
    for(const [code,native] of options)select.append(new Option(native,code));
    select.value=current;
    const caption=document.createElement('p');
    caption.textContent='Your choice is saved to this device and your account when signed in. You can change it again anytime.';
    const confirm=document.createElement('button');
    confirm.type='button';
    confirm.className='zlang-confirm';
    confirm.textContent='Apply language';
    panel.append(title,select,caption,confirm);
    wrapper.append(trigger,panel);
    const dest=onTV?document.querySelector('.tv-tools'):null;
    (dest||document.body).append(wrapper);
    const close=()=>{panel.hidden=true;trigger.setAttribute('aria-expanded','false');};
    const open=()=>{panel.hidden=false;trigger.setAttribute('aria-expanded','true');select.focus({preventScroll:true});};
    trigger.addEventListener('click',()=>{
      if(onTV){
        // Reuse the existing Fire TV modal, which already understands
        // D-pad arrows and Enter; the floating menu's HTML select does not.
        window.zorviTvOpenLanguageSetup?.();
        return;
      }
      if(panel.hidden)open();else close();
    });
    confirm.addEventListener('click',()=>{apply(select.value,{save:true,refresh:true});close();});
    document.addEventListener('pointerdown',event=>{if(!wrapper.contains(event.target))close();});
    document.addEventListener('keydown',event=>{
      if(event.key==='Escape'&&!panel.hidden){event.preventDefault();close();trigger.focus({preventScroll:true});}
    });
    // The TV has an existing dedicated language settings modal. Keep it
    // available in addition to this clearly labelled control.
  }
  function showWelcomeLanguage() {
    // TV onboarding already has its own remote-friendly language dialog.
    if(document.documentElement.classList.contains('zorvi-tv'))return;
    if(document.getElementById('zLangWelcome'))return;
    const backdrop=document.createElement('div');
    backdrop.className='zlang-welcome-backdrop';
    backdrop.id='zLangWelcome';
    backdrop.setAttribute('data-i18n-skip','');
    const dialog=document.createElement('section');
    dialog.className='zlang-welcome';
    dialog.setAttribute('role','dialog');
    dialog.setAttribute('aria-modal','true');
    dialog.setAttribute('aria-labelledby','zLangWelcomeTitle');
    const eyebrow=document.createElement('p');
    eyebrow.className='zlang-eyebrow';
    eyebrow.textContent='ZORVI · PERSONALIZE';
    const heading=document.createElement('h2');
    heading.id='zLangWelcomeTitle';
    heading.textContent='Choose your language';
    const caption=document.createElement('p');
    caption.textContent='Select the language you want Zorvi to use. English is selected by default, and you can change this anytime.';
    const label=document.createElement('label');
    label.htmlFor='zLangWelcomeSelect';
    label.textContent='Website language';
    const select=document.createElement('select');
    select.id='zLangWelcomeSelect';
    for(const [code,native] of options)select.append(new Option(native,code));
    select.value='en';
    const confirm=document.createElement('button');
    confirm.type='button';
    confirm.className='zlang-primary';
    confirm.textContent='Use selected language';
    const english=document.createElement('button');
    english.type='button';
    english.className='zlang-secondary';
    english.textContent='Continue in English';
    const choose=async code=>{
      confirm.disabled=true;
      english.disabled=true;
      apply(code,{save:true,refresh:false,persist:false});
      if(userId) await persistAccount(code);
      backdrop.remove();
      // Refresh translated metadata and render the selected language at once.
      location.reload();
    };
    confirm.addEventListener('click',()=>choose(select.value));
    english.addEventListener('click',()=>choose('en'));
    dialog.append(eyebrow,heading,caption,label,select,confirm,english);
    backdrop.append(dialog);
    document.body.append(backdrop);
    requestAnimationFrame(()=>select.focus({preventScroll:true}));
    // Prevent typing/navigation from leaking into the underlying site.
    backdrop.addEventListener('keydown',event=>{
      if(event.key!=='Tab')return;
      const focusables=[select,confirm,english];
      const i=focusables.indexOf(document.activeElement);
      if(event.shiftKey && i===0){event.preventDefault();english.focus();}
      else if(!event.shiftKey && i===2){event.preventDefault();select.focus();}
    });
  }
  async function hydrateAccount() {
    try {
      const auth=await originalFetch('/api/auth/me',{credentials:'same-origin',cache:'no-store'}).then(r=>r.ok?r.json():null);
      const id=auth?.user?.id;
      if(!id)return;
      userId=id;
      const data=await originalFetch('/api/profile/language',{credentials:'same-origin',cache:'no-store'})
        .then(r=>r.ok?r.json():null);
      if(userChanged) {
        void persistAccount(current);
      } else if(byCode[data?.language] && data.language!==current) {
        // A previously chosen account language follows that member across devices.
        apply(data.language,{save:true,refresh:true,fromAccount:true});
      } else if(data?.shouldPrompt === true && !byCode[data?.language]) {
        // The backend marks only accounts registered after rollout. Existing
        // accounts and anonymous visitors are never interrupted by this modal.
        if(document.documentElement.classList.contains('zorvi-tv')) {
          window.zorviTvOpenLanguageSetup?.();
        } else {
          showWelcomeLanguage();
        }
      }
    }catch{}
  }
  function initialize() {
    if(ready)return;
    ready=true;
    walk(document.body);
    mountSelector();
    mountProfileLanguage();
    // Do not show the language welcome dialog before checking account
    // eligibility. Everyone has the persistent language control below.
    const observer=new MutationObserver(records=>{
      if(ignoreObserver || queued)return;
      queued=true;
      queueMicrotask(()=>{
        queued=false;
        ignoreObserver=true;
        for(const record of records) {
          if(record.type==='characterData')walk(record.target);
          else if(record.type==='childList')for(const node of record.addedNodes)walk(node);
        }
        ignoreObserver=false;
        mountProfileLanguage();
      });
    });
    observer.observe(document.body,{childList:true,subtree:true,characterData:true});
    if(document.documentElement.classList.contains('zorvi-tv')) {
      const form=document.getElementById('tvPreferencesForm');
      form?.addEventListener('submit',()=>{
        const code=document.getElementById('tvUiLanguage')?.value;
        if(byCode[code])setTimeout(()=>apply(code,{save:true,refresh:false}),0);
      });
    }
    if(new URLSearchParams(location.search).get('language')==='1' &&
       !document.documentElement.classList.contains('zorvi-tv')) {
      document.getElementById('zSiteLangButton')?.click();
      try {
        const url=new URL(location.href);
        url.searchParams.delete('language');
        history.replaceState(history.state,'',url.pathname+url.search+url.hash);
      } catch {}
    }
    void hydrateAccount();
  }
  window.ZorviSiteLanguage={get:()=>current,set:(code,opts={})=>apply(code,{save:true,refresh:true,...opts}),
    translate:translation,options:options.map(([code,name])=>({code,name})),storageKey:siteKey};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initialize,{once:true});
  else initialize();
})();
