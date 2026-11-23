/* Zorvi Fire TV UI language pack. Preview-only; no external translation service. */
(() => {
  'use strict';
  if (!['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase())) return;

  const groups = {"nav":["home","movies","series","myList","liveTv","donate","search","play","pause","resume","resumeWatching","signInSync","titleSearch","space","delete","clear","chooseTitle","changeRow","select","back"],"settings":["localeTitle","localeIntro","displayLanguage","spokenLanguage","regionRecommendations","audioNote","saveContinue","signOut","settings","welcome"],"discovery":["searchResults","searchHint","searching","noMatches","searchFailed","loading","noTitles","moviesIn","seriesIn","popularIn","justReleased","regionPopular","noLanguageTitles","filmOnZorvi","seriesOnZorvi","movie"],"player":["startVideo","servers","retry","episodes","nextEpisode","tryNext","skipIntro","sourceControls","backBrowse","loadingVideo","rewind","forward","playbackPosition","chooseServer","videoSource","season","seasons","noPlayConfirm"],"pair":["signInTV","createAccountTV","pairingExpiry","scanPhone"],"auth":["email","password","signIn","createAccount","usePhone","remoteHelp","pairIntro","pairStep1","pairStep2","pairSecure","codeRefresh","nextCode","connecting","checkAccount","waitingPhone","qrInstruction"]};
  const english = {"nav":"Home|Movies|Series|My List|Live TV|Donate|Search|Play|Pause|Resume|Resume Watching|Sign in to sync|Movie or series title|Space|Delete|Clear|Choose title|Change row|Select|Back","settings":"Your language, your films|Choose the language for titles and menus, the original spoken language you want to browse, and your region.|Title and menu language|Browse movies and series originally in|Film recommendations for|A streaming provider may offer other audio tracks, but Zorvi cannot create a missing dub.|Save & Continue|Sign out of this TV|Language & Region|Welcome to Zorvi","discovery":"Search results|Enter a title to search.|Searching…|No matching movies or series.|Search is unavailable right now. Try again.|Loading titles…|No titles are available right now.|Movies in {language}|Series in {language}|Popular in {language}|Just Released|Popular for your region|No titles found in {language}.|Film on Zorvi|Series on Zorvi|Movie","player":"Start Video|Servers|Retry|Episodes|Next Episode|Try Next|Skip Intro|Source Controls|Back to browsing|Loading video…|Rewind 10 seconds|Forward 10 seconds|Playback position|Choose server|Choosing a video source…|Season|Seasons|Playback not confirmed. Press Play or Retry.","pair":"Sign in on TV|Create account on TV|Your pairing code updates automatically every five minutes.|Scan with your phone camera","auth":"Email address|Password|Sign in|Create account|Use phone pairing instead|Remote: ↑ ↓ ← → move · OK select · Back to phone pairing|Sign in or create your Zorvi account here on the TV, or use your phone.|STEP 1 — PHONE OR COMPUTER|STEP 2 — ENTER THIS CODE ON YOUR PHONE|Sign in securely using your Fire TV keyboard. Passwords are sent only to Zorvi over HTTPS, never stored by this screen.|Code refreshes automatically every five minutes.|Next code in {time}|Connecting…|Checking your account…|Waiting for your phone to connect…|Scan the QR code and sign in, or open {url}."};
  const localized = {"es":{"nav":"Inicio|Películas|Series|Mi lista|TV en directo|Donar|Buscar|Reproducir|Pausar|Reanudar|Seguir viendo|Iniciar sesión para sincronizar|Título de película o serie|Espacio|Borrar|Limpiar|Elegir título|Cambiar fila|Seleccionar|Atrás","settings":"Tu idioma, tus películas|Elige el idioma de los títulos y menús, el idioma original que quieres explorar y tu región.|Idioma de títulos y menús|Ver películas y series originalmente en|Recomendaciones de películas para|El proveedor puede ofrecer otras pistas de audio, pero Zorvi no puede crear un doblaje inexistente.|Guardar y continuar|Cerrar sesión en este TV|Idioma y región|Te damos la bienvenida a Zorvi","discovery":"Resultados de búsqueda|Escribe un título para buscar.|Buscando…|No hay películas ni series coincidentes.|La búsqueda no está disponible. Inténtalo de nuevo.|Cargando títulos…|No hay títulos disponibles ahora.|Películas en {language}|Series en {language}|Popular en {language}|Estrenos recientes|Popular en tu región|No se encontraron títulos en {language}.|Película en Zorvi|Serie en Zorvi|Película","player":"Iniciar vídeo|Servidores|Reintentar|Episodios|Siguiente episodio|Probar otro|Saltar intro|Controles de la fuente|Volver a explorar|Cargando vídeo…|Retroceder 10 segundos|Avanzar 10 segundos|Posición de reproducción|Elegir servidor|Buscando fuente de vídeo…|Temporada|Temporadas|No se confirmó la reproducción. Pulsa Reproducir o Reintentar.","pair":"Iniciar sesión en el TV|Crear cuenta en el TV|El código de vinculación se actualiza automáticamente cada cinco minutos.|Escanea con la cámara del teléfono","auth":"Correo electrónico|Contraseña|Iniciar sesión|Crear cuenta|Vincular con el teléfono|Mando: ↑ ↓ ← → mover · OK seleccionar · Atrás volver al teléfono|Inicia sesión o crea tu cuenta de Zorvi en el televisor o usa el teléfono.|PASO 1 — TELÉFONO U ORDENADOR|PASO 2 — INTRODUCE ESTE CÓDIGO EN EL TELÉFONO|Inicia sesión con seguridad con el teclado de Fire TV. Zorvi recibe la contraseña por HTTPS y no la guarda en esta pantalla.|El código se renueva automáticamente cada cinco minutos.|Nuevo código en {time}|Conectando…|Comprobando tu cuenta…|Esperando la conexión del teléfono…|Escanea el código e inicia sesión o abre {url}."},"fr":{"nav":"Accueil|Films|Séries|Ma liste|TV en direct|Faire un don|Rechercher|Lire|Pause|Reprendre|Reprendre la lecture|Se connecter pour synchroniser|Titre de film ou de série|Espace|Effacer|Vider|Choisir un titre|Changer de ligne|Sélectionner|Retour","settings":"Votre langue, vos films|Choisissez la langue des titres et des menus, la langue originale des contenus et votre région.|Langue des titres et menus|Voir les films et séries en langue originale|Recommandations de films pour|Une plateforme peut proposer d'autres pistes audio, mais Zorvi ne peut pas créer un doublage absent.|Enregistrer et continuer|Se déconnecter de cette TV|Langue et région|Bienvenue sur Zorvi","discovery":"Résultats de recherche|Saisissez un titre à rechercher.|Recherche…|Aucun film ni série correspondant.|Recherche indisponible. Réessayez.|Chargement des titres…|Aucun titre disponible pour le moment.|Films en {language}|Séries en {language}|Populaire en {language}|Nouveautés|Populaire dans votre région|Aucun titre trouvé en {language}.|Film sur Zorvi|Série sur Zorvi|Film","player":"Lancer la vidéo|Serveurs|Réessayer|Épisodes|Épisode suivant|Essayer un autre|Passer l'intro|Commandes du lecteur|Retour au catalogue|Chargement vidéo…|Reculer de 10 secondes|Avancer de 10 secondes|Position de lecture|Choisir un serveur|Recherche d'une source vidéo…|Saison|Saisons|Lecture non confirmée. Appuyez sur Lire ou Réessayer.","pair":"Se connecter sur la TV|Créer un compte sur la TV|Le code d'association est renouvelé automatiquement toutes les cinq minutes.|Scannez avec l'appareil photo de votre téléphone","auth":"Adresse e-mail|Mot de passe|Se connecter|Créer un compte|Associer avec le téléphone|Télécommande : ↑ ↓ ← → déplacer · OK choisir · Retour au téléphone|Connectez-vous ou créez votre compte Zorvi sur la TV ou avec votre téléphone.|ÉTAPE 1 — TÉLÉPHONE OU ORDINATEUR|ÉTAPE 2 — SAISISSEZ CE CODE SUR VOTRE TÉLÉPHONE|Connectez-vous en sécurité avec le clavier Fire TV. Le mot de passe est envoyé à Zorvi par HTTPS et n'est pas conservé ici.|Le code est renouvelé automatiquement toutes les cinq minutes.|Nouveau code dans {time}|Connexion…|Vérification du compte…|En attente de votre téléphone…|Scannez le code puis connectez-vous ou ouvrez {url}."},"de":{"nav":"Startseite|Filme|Serien|Meine Liste|Live-TV|Spenden|Suchen|Abspielen|Pause|Fortsetzen|Weiter ansehen|Zur Synchronisierung anmelden|Film- oder Serientitel|Leerzeichen|Löschen|Leeren|Titel wählen|Zeile wechseln|Auswählen|Zurück","settings":"Deine Sprache, deine Filme|Wähle die Sprache für Titel und Menüs, die ursprüngliche Filmsprache und deine Region.|Sprache für Titel und Menüs|Filme und Serien im Original auf|Filmempfehlungen für|Ein Anbieter kann weitere Tonspuren haben, aber Zorvi kann keine fehlende Synchronfassung erstellen.|Speichern und fortfahren|Von diesem TV abmelden|Sprache und Region|Willkommen bei Zorvi","discovery":"Suchergebnisse|Gib einen Titel ein.|Suche läuft…|Keine passenden Filme oder Serien.|Suche derzeit nicht verfügbar. Versuche es erneut.|Titel werden geladen…|Derzeit sind keine Titel verfügbar.|Filme auf {language}|Serien auf {language}|Beliebt auf {language}|Neu erschienen|Beliebt in deiner Region|Keine Titel auf {language} gefunden.|Film bei Zorvi|Serie bei Zorvi|Film","player":"Video starten|Server|Erneut versuchen|Folgen|Nächste Folge|Andere Quelle|Intro überspringen|Quellensteuerung|Zurück zur Übersicht|Video wird geladen…|10 Sekunden zurück|10 Sekunden vor|Wiedergabeposition|Server wählen|Videoquelle wird gesucht…|Staffel|Staffeln|Wiedergabe nicht bestätigt. Drücke Abspielen oder Erneut versuchen.","pair":"Am TV anmelden|Am TV Konto erstellen|Der Kopplungscode wird alle fünf Minuten automatisch erneuert.|Mit der Handykamera scannen","auth":"E-Mail-Adresse|Passwort|Anmelden|Konto erstellen|Stattdessen mit Handy koppeln|Fernbedienung: ↑ ↓ ← → bewegen · OK wählen · Zurück zur Handy-Kopplung|Melde dich auf dem Fernseher an oder erstelle ein Zorvi-Konto. Alternativ geht es per Handy.|SCHRITT 1 — HANDY ODER COMPUTER|SCHRITT 2 — CODE AUF DEM HANDY EINGEBEN|Sicher mit der Fire-TV-Tastatur anmelden. Dein Passwort geht nur per HTTPS an Zorvi und wird hier nicht gespeichert.|Der Kopplungscode wird alle fünf Minuten automatisch erneuert.|Neuer Code in {time}|Verbindung wird hergestellt…|Konto wird geprüft…|Warten auf dein Handy…|Scanne den Code und melde dich an oder öffne {url}."},"it":{"nav":"Home|Film|Serie|La mia lista|TV in diretta|Dona|Cerca|Riproduci|Pausa|Riprendi|Continua a guardare|Accedi per sincronizzare|Titolo di film o serie|Spazio|Elimina|Cancella|Scegli titolo|Cambia riga|Seleziona|Indietro","settings":"La tua lingua, i tuoi film|Scegli la lingua di titoli e menu, la lingua originale dei contenuti e la tua regione.|Lingua di titoli e menu|Sfoglia film e serie originariamente in|Consigli sui film per|Il servizio può offrire altre tracce audio, ma Zorvi non può creare un doppiaggio mancante.|Salva e continua|Esci da questo TV|Lingua e regione|Benvenuto su Zorvi","discovery":"Risultati di ricerca|Inserisci un titolo da cercare.|Ricerca…|Nessun film o serie corrispondente.|Ricerca non disponibile. Riprova.|Caricamento titoli…|Nessun titolo disponibile ora.|Film in {language}|Serie in {language}|Popolari in {language}|Appena usciti|Popolari nella tua regione|Nessun titolo trovato in {language}.|Film su Zorvi|Serie su Zorvi|Film","player":"Avvia video|Server|Riprova|Episodi|Episodio successivo|Prova un altro|Salta introduzione|Controlli della sorgente|Torna alla ricerca|Caricamento video…|Indietro di 10 secondi|Avanti di 10 secondi|Posizione riproduzione|Scegli server|Ricerca sorgente video…|Stagione|Stagioni|Riproduzione non confermata. Premi Riproduci o Riprova.","pair":"Accedi sul TV|Crea account sul TV|Il codice di associazione si aggiorna ogni cinque minuti.|Scansiona con la fotocamera del telefono","auth":"Indirizzo email|Password|Accedi|Crea account|Associa con il telefono|Telecomando: ↑ ↓ ← → sposta · OK seleziona · Indietro al telefono|Accedi o crea il tuo account Zorvi sulla TV oppure usa il telefono.|PASSO 1 — TELEFONO O COMPUTER|PASSO 2 — INSERISCI QUESTO CODICE SUL TELEFONO|Accedi in sicurezza con la tastiera Fire TV. La password viene inviata a Zorvi tramite HTTPS e non memorizzata qui.|Il codice si rinnova automaticamente ogni cinque minuti.|Nuovo codice tra {time}|Connessione…|Verifica dell'account…|In attesa del telefono…|Scansiona il codice e accedi oppure apri {url}."},"pt":{"nav":"Início|Filmes|Séries|Minha lista|TV ao vivo|Doar|Buscar|Reproduzir|Pausar|Retomar|Continuar assistindo|Entrar para sincronizar|Título de filme ou série|Espaço|Apagar|Limpar|Escolher título|Mudar linha|Selecionar|Voltar","settings":"Seu idioma, seus filmes|Escolha o idioma dos títulos e menus, o idioma original dos conteúdos e sua região.|Idioma dos títulos e menus|Ver filmes e séries originalmente em|Recomendações de filmes para|O provedor pode oferecer outras faixas de áudio, mas o Zorvi não pode criar uma dublagem ausente.|Salvar e continuar|Sair desta TV|Idioma e região|Boas-vindas ao Zorvi","discovery":"Resultados da busca|Digite um título para buscar.|Buscando…|Nenhum filme ou série encontrado.|Busca indisponível. Tente novamente.|Carregando títulos…|Nenhum título disponível agora.|Filmes em {language}|Séries em {language}|Popular em {language}|Lançamentos|Popular na sua região|Nenhum título encontrado em {language}.|Filme no Zorvi|Série no Zorvi|Filme","player":"Iniciar vídeo|Servidores|Tentar novamente|Episódios|Próximo episódio|Tentar outro|Pular abertura|Controles da fonte|Voltar ao catálogo|Carregando vídeo…|Voltar 10 segundos|Avançar 10 segundos|Posição de reprodução|Escolher servidor|Escolhendo fonte de vídeo…|Temporada|Temporadas|Reprodução não confirmada. Aperte Reproduzir ou Tentar novamente.","pair":"Entrar na TV|Criar conta na TV|O código de pareamento é atualizado automaticamente a cada cinco minutos.|Escaneie com a câmera do celular","auth":"E-mail|Senha|Entrar|Criar conta|Parear pelo celular|Controle: ↑ ↓ ← → mover · OK selecionar · Voltar ao pareamento|Entre ou crie sua conta Zorvi na TV ou use seu celular.|ETAPA 1 — CELULAR OU COMPUTADOR|ETAPA 2 — DIGITE ESTE CÓDIGO NO CELULAR|Entre com segurança pelo teclado do Fire TV. A senha é enviada ao Zorvi por HTTPS e não fica salva nesta tela.|O código é renovado automaticamente a cada cinco minutos.|Novo código em {time}|Conectando…|Verificando sua conta…|Aguardando seu celular…|Escaneie o código e entre ou abra {url}."},"hi":{"nav":"होम|फ़िल्में|सीरीज़|मेरी सूची|लाइव टीवी|दान करें|खोजें|चलाएँ|रोकें|फिर चलाएँ|देखना जारी रखें|सिंक करने के लिए साइन इन करें|फ़िल्म या सीरीज़ का नाम|स्पेस|मिटाएँ|साफ़ करें|शीर्षक चुनें|पंक्ति बदलें|चुनें|वापस","settings":"आपकी भाषा, आपकी फ़िल्में|शीर्षक और मेनू की भाषा, मूल बोली जाने वाली भाषा और अपना क्षेत्र चुनें।|शीर्षक और मेनू की भाषा|मूल रूप से इस भाषा की फ़िल्में और सीरीज़ देखें|इस क्षेत्र के लिए फ़िल्म सुझाव|स्ट्रीमिंग प्रदाता दूसरी ऑडियो ट्रैक दे सकता है, लेकिन Zorvi डबिंग नहीं बना सकता।|सहेजें और आगे बढ़ें|इस टीवी से साइन आउट करें|भाषा और क्षेत्र|Zorvi में आपका स्वागत है","discovery":"खोज परिणाम|खोजने के लिए नाम लिखें।|खोज जारी है…|कोई मेल खाती फ़िल्म या सीरीज़ नहीं मिली।|खोज उपलब्ध नहीं है। फिर कोशिश करें।|शीर्षक लोड हो रहे हैं…|अभी कोई शीर्षक उपलब्ध नहीं है।|{language} में फ़िल्में|{language} में सीरीज़|{language} में लोकप्रिय|नई रिलीज़|आपके क्षेत्र में लोकप्रिय|{language} में कोई शीर्षक नहीं मिला।|Zorvi पर फ़िल्म|Zorvi पर सीरीज़|फ़िल्म","player":"वीडियो शुरू करें|सर्वर|फिर कोशिश करें|एपिसोड|अगला एपिसोड|दूसरा आज़माएँ|इंट्रो छोड़ें|स्रोत नियंत्रण|ब्राउज़िंग पर वापस|वीडियो लोड हो रहा है…|10 सेकंड पीछे|10 सेकंड आगे|प्लेबैक स्थिति|सर्वर चुनें|वीडियो स्रोत चुना जा रहा है…|सीज़न|सीज़न|प्लेबैक की पुष्टि नहीं हुई। चलाएँ या फिर कोशिश करें दबाएँ।","pair":"टीवी पर साइन इन करें|टीवी पर खाता बनाएँ|पेयरिंग कोड हर पाँच मिनट में अपने-आप बदलता है।|फ़ोन के कैमरे से स्कैन करें","auth":"ईमेल पता|पासवर्ड|साइन इन|खाता बनाएँ|फ़ोन से पेयर करें|रिमोट: ↑ ↓ ← → चलाएँ · OK चुनें · वापस फ़ोन पेयरिंग|टीवी पर अपने Zorvi खाते में साइन इन करें या नया खाता बनाएँ, या फ़ोन का उपयोग करें।|चरण 1 — फ़ोन या कंप्यूटर|चरण 2 — फ़ोन पर यह कोड डालें|Fire TV कीबोर्ड से सुरक्षित साइन इन करें। पासवर्ड HTTPS से Zorvi को भेजा जाता है, इस स्क्रीन पर सहेजा नहीं जाता।|कोड हर पाँच मिनट में अपने-आप बदलता है।|अगला कोड {time} में|कनेक्ट हो रहा है…|खाते की जाँच हो रही है…|आपके फ़ोन का इंतज़ार है…|कोड स्कैन करके साइन इन करें या {url} खोलें।"},"ja":{"nav":"ホーム|映画|シリーズ|マイリスト|ライブTV|寄付|検索|再生|一時停止|再開|視聴を再開|同期するにはログイン|映画またはシリーズ名|スペース|削除|クリア|作品を選ぶ|行を切り替え|決定|戻る","settings":"あなたの言語で映画を|作品名とメニューの言語、視聴したい原語、地域を選択してください。|作品名とメニューの言語|元の音声が次の言語の作品を表示|おすすめの対象地域|配信元によって音声トラックは異なります。Zorviでは存在しない吹替を追加できません。|保存して続行|このTVからログアウト|言語と地域|Zorviへようこそ","discovery":"検索結果|作品名を入力してください。|検索中…|一致する作品がありません。|検索できません。再試行してください。|作品を読み込み中…|現在利用可能な作品はありません。|{language}の映画|{language}のシリーズ|{language}の人気作品|新着|地域の人気作品|{language}の作品が見つかりません。|Zorviの映画|Zorviのシリーズ|映画","player":"動画を再生|サーバー|再試行|エピソード|次のエピソード|別のサーバー|イントロをスキップ|配信元の操作|一覧に戻る|動画を読み込み中…|10秒戻る|10秒進む|再生位置|サーバーを選択|動画ソースを選択中…|シーズン|シーズン|再生を確認できません。再生または再試行を押してください。","pair":"TVでログイン|TVでアカウント作成|ペアリングコードは5分ごとに自動更新されます。|スマートフォンのカメラでスキャン","auth":"メールアドレス|パスワード|ログイン|アカウント作成|スマホでペアリング|リモコン: ↑ ↓ ← → 移動 · OK 決定 · 戻る スマホで接続|TVでZorviにログインまたは登録するか、スマホをご利用ください。|手順1 — スマホまたはパソコン|手順2 — このコードをスマホに入力|Fire TVのキーボードで安全にログインできます。パスワードはHTTPSで送信され、この画面には保存されません。|コードは5分ごとに自動更新されます。|次のコードまで {time}|接続中…|アカウント確認中…|スマホからの接続を待機中…|コードをスキャンしてログインするか、{url}を開いてください。"},"ko":{"nav":"홈|영화|시리즈|내 목록|라이브 TV|후원|검색|재생|일시정지|다시 재생|이어 보기|동기화하려면 로그인|영화 또는 시리즈 제목|공백|삭제|지우기|작품 선택|줄 변경|선택|뒤로","settings":"내 언어로 보는 영화|제목과 메뉴 언어, 원어 콘텐츠 언어와 지역을 선택하세요.|제목 및 메뉴 언어|다음 원어의 영화와 시리즈 보기|추천 지역|스트리밍 제공처에 따라 음성 트랙이 다릅니다. Zorvi는 없는 더빙을 만들 수 없습니다.|저장하고 계속|이 TV에서 로그아웃|언어 및 지역|Zorvi에 오신 것을 환영합니다","discovery":"검색 결과|검색할 제목을 입력하세요.|검색 중…|일치하는 영화나 시리즈가 없습니다.|검색할 수 없습니다. 다시 시도하세요.|작품 불러오는 중…|현재 이용 가능한 작품이 없습니다.|{language} 영화|{language} 시리즈|{language} 인기작|최신 공개|내 지역 인기작|{language} 작품을 찾지 못했습니다.|Zorvi 영화|Zorvi 시리즈|영화","player":"영상 시작|서버|다시 시도|에피소드|다음 에피소드|다른 서버 시도|인트로 건너뛰기|소스 제어|목록으로 돌아가기|영상 불러오는 중…|10초 뒤로|10초 앞으로|재생 위치|서버 선택|영상 소스 선택 중…|시즌|시즌|재생을 확인할 수 없습니다. 재생 또는 다시 시도를 누르세요.","pair":"TV에서 로그인|TV에서 계정 만들기|페어링 코드는 5분마다 자동으로 갱신됩니다.|휴대전화 카메라로 스캔","auth":"이메일 주소|비밀번호|로그인|계정 만들기|휴대전화로 연결|리모컨: ↑ ↓ ← → 이동 · OK 선택 · 뒤로 휴대전화 연결|TV에서 Zorvi에 로그인하거나 가입하세요. 휴대전화도 사용할 수 있습니다.|1단계 — 휴대전화 또는 컴퓨터|2단계 — 휴대전화에 이 코드 입력|Fire TV 키보드로 안전하게 로그인하세요. 비밀번호는 HTTPS로 전송되며 이 화면에 저장되지 않습니다.|코드는 5분마다 자동 갱신됩니다.|새 코드까지 {time}|연결 중…|계정 확인 중…|휴대전화 연결 대기 중…|코드를 스캔해 로그인하거나 {url}을 여세요."},"ar":{"nav":"الرئيسية|أفلام|مسلسلات|قائمتي|تلفزيون مباشر|تبرع|بحث|تشغيل|إيقاف مؤقت|استئناف|متابعة المشاهدة|سجّل الدخول للمزامنة|عنوان فيلم أو مسلسل|مسافة|حذف|مسح|اختر العنوان|غيّر الصف|اختيار|رجوع","settings":"لغتك وأفلامك|اختر لغة العناوين والقوائم ولغة الأعمال الأصلية والمنطقة.|لغة العناوين والقوائم|عرض أفلام ومسلسلات بلغتها الأصلية|توصيات الأفلام لمنطقة|قد يوفّر المصدر مسارات صوت أخرى، لكن Zorvi لا يستطيع إنشاء دبلجة غير متاحة.|حفظ ومتابعة|تسجيل الخروج من هذا التلفاز|اللغة والمنطقة|مرحبًا بك في Zorvi","discovery":"نتائج البحث|اكتب عنوانًا للبحث.|جارٍ البحث…|لا توجد أفلام أو مسلسلات مطابقة.|البحث غير متاح الآن. حاول مجددًا.|جارٍ تحميل العناوين…|لا توجد عناوين متاحة الآن.|أفلام باللغة {language}|مسلسلات باللغة {language}|الأكثر رواجًا باللغة {language}|إصدارات حديثة|الأكثر رواجًا في منطقتك|لم يُعثر على عناوين باللغة {language}.|فيلم على Zorvi|مسلسل على Zorvi|فيلم","player":"بدء الفيديو|خوادم|إعادة المحاولة|حلقات|الحلقة التالية|جرّب غيره|تخطي المقدمة|التحكم بالمصدر|العودة للتصفح|جارٍ تحميل الفيديو…|تراجع 10 ثوانٍ|تقدم 10 ثوانٍ|موضع التشغيل|اختر خادمًا|جارٍ اختيار مصدر الفيديو…|موسم|مواسم|تعذر تأكيد التشغيل. اضغط تشغيل أو إعادة المحاولة.","pair":"تسجيل الدخول على التلفاز|إنشاء حساب على التلفاز|يتم تحديث رمز الربط تلقائيًا كل خمس دقائق.|امسح بالكاميرا على هاتفك","auth":"البريد الإلكتروني|كلمة المرور|تسجيل الدخول|إنشاء حساب|الربط باستخدام الهاتف|الريموت: ↑ ↓ ← → تحريك · OK اختيار · رجوع للربط بالهاتف|سجل الدخول إلى حساب Zorvi أو أنشئ حسابًا على التلفاز، أو استخدم الهاتف.|الخطوة 1 — هاتف أو حاسوب|الخطوة 2 — أدخل هذا الرمز على هاتفك|سجل الدخول بأمان بلوحة مفاتيح Fire TV. تُرسل كلمات المرور عبر HTTPS ولا تُخزن على هذه الشاشة.|يتجدد الرمز تلقائيًا كل خمس دقائق.|الرمز الجديد خلال {time}|جارٍ الاتصال…|جارٍ فحص حسابك…|بانتظار اتصال الهاتف…|امسح الرمز وسجّل الدخول أو افتح {url}."},"tr":{"nav":"Ana sayfa|Filmler|Diziler|Listem|Canlı TV|Bağış yap|Ara|Oynat|Duraklat|Sürdür|İzlemeye devam et|Eşitlemek için giriş yap|Film veya dizi adı|Boşluk|Sil|Temizle|Yapım seç|Satır değiştir|Seç|Geri","settings":"Diliniz, filmleriniz|Başlık ve menü dilini, orijinal konuşma dilini ve bölgenizi seçin.|Başlık ve menü dili|Orijinal dili şu olan filmleri ve dizileri göster|Film önerileri için bölge|Yayıncı farklı ses seçenekleri sunabilir, ancak Zorvi eksik dublajı oluşturamaz.|Kaydet ve devam et|Bu TV'den çıkış yap|Dil ve bölge|Zorvi'ye hoş geldiniz","discovery":"Arama sonuçları|Aramak için bir başlık girin.|Aranıyor…|Eşleşen film veya dizi yok.|Arama kullanılamıyor. Tekrar deneyin.|Yapımlar yükleniyor…|Şu anda yapım bulunmuyor.|{language} filmleri|{language} dizileri|{language} popülerleri|Yeni çıkanlar|Bölgenizde popüler|{language} dilinde yapım bulunamadı.|Zorvi'de film|Zorvi'de dizi|Film","player":"Videoyu başlat|Sunucular|Yeniden dene|Bölümler|Sonraki bölüm|Başkasını dene|Girişi atla|Kaynak kontrolleri|Kataloğa dön|Video yükleniyor…|10 saniye geri|10 saniye ileri|Oynatma konumu|Sunucu seç|Video kaynağı seçiliyor…|Sezon|Sezonlar|Oynatma doğrulanamadı. Oynat veya Yeniden dene seçin.","pair":"TV'de oturum aç|TV'de hesap oluştur|Eşleştirme kodu her beş dakikada bir otomatik yenilenir.|Telefon kamerasıyla tarayın","auth":"E-posta adresi|Şifre|Giriş yap|Hesap oluştur|Telefonla eşleştir|Kumanda: ↑ ↓ ← → gezin · OK seç · Geri telefonla eşleştirme|TV'den Zorvi hesabına giriş yapın veya hesap oluşturun ya da telefonunuzu kullanın.|1. ADIM — TELEFON VEYA BİLGİSAYAR|2. ADIM — KODU TELEFONA GİRİN|Fire TV klavyesiyle güvenle giriş yapın. Parolalar yalnızca HTTPS ile Zorvi'ye gönderilir, bu ekranda saklanmaz.|Kod her beş dakikada bir otomatik yenilenir.|Yeni koda {time}|Bağlanıyor…|Hesabın kontrol ediliyor…|Telefon bağlantısı bekleniyor…|Kodu tarayıp giriş yapın veya {url} adresini açın."},"nl":{"nav":"Start|Films|Series|Mijn lijst|Live tv|Doneren|Zoeken|Afspelen|Pauzeren|Hervatten|Verder kijken|Aanmelden om te synchroniseren|Film- of serietitel|Spatie|Verwijderen|Wissen|Titel kiezen|Rij wisselen|Selecteren|Terug","settings":"Jouw taal, jouw films|Kies de taal van titels en menu's, de oorspronkelijke gesproken taal en je regio.|Taal van titels en menu's|Films en series oorspronkelijk in|Filmaanbevelingen voor|Een aanbieder kan andere audiotracks hebben, maar Zorvi kan geen ontbrekende nasynchronisatie maken.|Opslaan en doorgaan|Afmelden op deze tv|Taal en regio|Welkom bij Zorvi","discovery":"Zoekresultaten|Voer een titel in om te zoeken.|Zoeken…|Geen overeenkomende films of series.|Zoeken is niet beschikbaar. Probeer opnieuw.|Titels laden…|Momenteel geen titels beschikbaar.|Films in {language}|Series in {language}|Populair in {language}|Net verschenen|Populair in jouw regio|Geen titels in {language} gevonden.|Film op Zorvi|Serie op Zorvi|Film","player":"Video starten|Servers|Opnieuw|Afleveringen|Volgende aflevering|Ander proberen|Intro overslaan|Bronbediening|Terug naar bladeren|Video laden…|10 seconden terug|10 seconden vooruit|Afspeelpositie|Server kiezen|Videobron wordt gekozen…|Seizoen|Seizoenen|Afspelen niet bevestigd. Druk op Afspelen of Opnieuw.","pair":"Aanmelden op tv|Account maken op tv|De koppelcode wordt elke vijf minuten automatisch vernieuwd.|Scan met de camera van je telefoon","auth":"E-mailadres|Wachtwoord|Aanmelden|Account maken|Koppelen met telefoon|Afstandsbediening: ↑ ↓ ← → bewegen · OK kiezen · Terug naar koppelen|Meld je aan of maak een Zorvi-account op de tv aan, of gebruik je telefoon.|STAP 1 — TELEFOON OF COMPUTER|STAP 2 — VUL DEZE CODE IN OP JE TELEFOON|Meld je veilig aan met het Fire TV-toetsenbord. Wachtwoorden gaan alleen via HTTPS naar Zorvi en worden hier niet opgeslagen.|De code wordt elke vijf minuten automatisch vernieuwd.|Nieuwe code over {time}|Verbinden…|Je account controleren…|Wachten op je telefoon…|Scan de code en meld je aan of open {url}."},"pl":{"nav":"Strona główna|Filmy|Seriale|Moja lista|Telewizja na żywo|Wesprzyj|Szukaj|Odtwórz|Pauza|Wznów|Kontynuuj oglądanie|Zaloguj się, aby synchronizować|Tytuł filmu lub serialu|Spacja|Usuń|Wyczyść|Wybierz tytuł|Zmień wiersz|Wybierz|Wstecz","settings":"Twój język, twoje filmy|Wybierz język tytułów i menu, oryginalny język treści oraz region.|Język tytułów i menu|Przeglądaj filmy i seriale oryginalnie w języku|Rekomendacje filmowe dla|Dostawca może oferować inne ścieżki audio, ale Zorvi nie może stworzyć brakującego dubbingu.|Zapisz i kontynuuj|Wyloguj się z tego TV|Język i region|Witaj w Zorvi","discovery":"Wyniki wyszukiwania|Wpisz tytuł do wyszukania.|Wyszukiwanie…|Brak pasujących filmów lub seriali.|Wyszukiwanie jest niedostępne. Spróbuj ponownie.|Wczytywanie tytułów…|Brak dostępnych tytułów.|Filmy po {language}|Seriale po {language}|Popularne po {language}|Nowości|Popularne w twoim regionie|Nie znaleziono tytułów po {language}.|Film na Zorvi|Serial na Zorvi|Film","player":"Uruchom wideo|Serwery|Ponów|Odcinki|Następny odcinek|Spróbuj innego|Pomiń intro|Sterowanie źródłem|Wróć do przeglądania|Wczytywanie wideo…|Cofnij o 10 sekund|Przewiń o 10 sekund|Pozycja odtwarzania|Wybierz serwer|Wybieranie źródła wideo…|Sezon|Sezony|Nie potwierdzono odtwarzania. Naciśnij Odtwórz lub Ponów.","pair":"Zaloguj na TV|Utwórz konto na TV|Kod parowania odnawia się automatycznie co pięć minut.|Zeskanuj aparatem telefonu","auth":"Adres e-mail|Hasło|Zaloguj się|Utwórz konto|Paruj przez telefon|Pilot: ↑ ↓ ← → poruszaj · OK wybierz · Wstecz do parowania|Zaloguj się lub utwórz konto Zorvi na TV albo użyj telefonu.|KROK 1 — TELEFON LUB KOMPUTER|KROK 2 — WPISZ KOD NA TELEFONIE|Zaloguj się bezpiecznie klawiaturą Fire TV. Hasło jest przesyłane do Zorvi przez HTTPS i nie jest tu zapisywane.|Kod odnawia się automatycznie co pięć minut.|Nowy kod za {time}|Łączenie…|Sprawdzanie konta…|Oczekiwanie na telefon…|Zeskanuj kod i zaloguj się lub otwórz {url}."}};
  const dictionary = {};
  const languages = {en:english,...localized};
  for (const [locale, parts] of Object.entries(languages)) {
    const dict = {};
    for (const [group, keys] of Object.entries(groups)) {
      const vals = parts[group].split('|');
      if (vals.length !== keys.length) throw new Error('TV translation size mismatch: '+locale+'/'+group);
      keys.forEach((key, index) => { dict[key] = vals[index]; });
    }
    dictionary[locale] = dict;
  }
  const prefsKey = 'zorvi:tv:preferences-v1';
  let code = 'en';
  try {
    if (localStorage.getItem('zorvi:site-language-chosen-v2') === 'yes') {
      code = localStorage.getItem('zorvi:site-language-v2') || 'en';
    }
  } catch {}
  if (!dictionary[code]) code = 'en';
  const tr = (key, params = {}) => {
    const text = (dictionary[code] && dictionary[code][key]) || dictionary.en[key] || key;
    return text.replace(/\{(\w+)\}/g, (_, name) => String(params[name] ?? '{' + name + '}'));
  };
  const reverse = Object.fromEntries(Object.entries(dictionary.en).map(([key, value]) => [value, key]));
  const fromEnglish = (text) => {
    if (typeof text !== 'string') return text;
    if (reverse[text]) return tr(reverse[text]);
    for (const prefix of ['▶ ', '↻ ', 'Ⅱ ']) {
      if (text.startsWith(prefix) && reverse[text.slice(prefix.length)])
        return prefix + tr(reverse[text.slice(prefix.length)]);
    }
    return text;
  };
  function setText(selector, key) {
    const node = document.querySelector(selector);
    if (node && node.textContent !== tr(key)) node.textContent = tr(key);
  }
  function attr(selector, name, key) {
    const node = document.querySelector(selector);
    if (node && node.getAttribute(name) !== tr(key)) node.setAttribute(name,tr(key));
  }
  function apply(next) {
    code = dictionary[next] ? next : 'en';
    document.documentElement.lang = code;
    const labels = {
      '[data-tv-view="home"] span':'home',
      '[data-tv-view="movies"] span':'movies',
      '[data-tv-view="series"] span':'series',
      '[data-tv-view="mylist"] span':'myList',
      '.tv-nav-live span':'liveTv',
      '#tvSearch h1':'search',
      '#tvSearch label[for="tvQuery"]':'titleSearch',
      '#tvSpace':'space',
      '#tvDelete':'delete',
      '#tvClear':'clear',
      '#tvLocaleTitle':'localeTitle',
      '#tvPreferencesForm > p:not(.tv-locale-kicker):not(.tv-locale-note)':'localeIntro',
      '#tvPreferencesForm label[for="tvUiLanguage"]':'displayLanguage',
      '#tvPreferencesForm label[for="tvAudioLanguage"]':'spokenLanguage',
      '#tvPreferencesForm label[for="tvRegion"]':'regionRecommendations',
      '#tvPreferencesForm .tv-locale-note':'audioNote',
      '#tvPreferencesForm [type="submit"]':'saveContinue',
      '#tvAppSignOut':'signOut',
      '#tvPairTitle':'welcome',
      '#tvPairSignIn':'signInTV',
      '#tvPairSignUp':'createAccountTV',
      '#tvPairQRCaption':'scanPhone'
    };
    for (const [selector,key] of Object.entries(labels)) setText(selector,key);
    // Do not replace nested inputs or the live countdown when changing the
    // labels. Text nodes are updated in place so forms remain functional.
    const expiry = document.querySelector('#tvPairDialog .tv-pair-expiry');
    if (expiry?.firstChild?.nodeType === 3) expiry.firstChild.nodeValue = tr('codeRefresh') + ' ';
    const form = document.getElementById('tvPairDirectForm');
    for (const [id,key] of [['tvPairEmail','email'],['tvPairPassword','password']]) {
      const label = form?.querySelector('label[for="'+id+'"]');
      if (label?.firstChild?.nodeType === 3) label.firstChild.nodeValue = tr(key) + ' ';
    }
    setText('#tvPairSubmit',document.getElementById('tvPairSubmit')?.dataset.mode === 'register' ? 'createAccount' : 'signIn');
    setText('#tvPairByPhone','usePhone');
    setText('.tv-pair-help','remoteHelp');
    setText('#tvPairIntro','pairIntro');
    const steps = document.querySelectorAll('#tvPairDialog .tv-pair-step');
    if (steps[0]) steps[0].textContent = tr('pairStep1');
    if (steps[1]) steps[1].textContent = tr('pairStep2');
    setText('#tvPairDirectForm > p','pairSecure');
    const donate = document.querySelector('.tv-donate-link');
    if (donate) donate.textContent = '♡ ' + tr('donate');
    setText('.tv-sync-link','signInSync');
    attr('#tvQuery','placeholder','titleSearch');
    attr('#tvSearchToggle','aria-label','search');
    attr('#tvQuery','aria-label','titleSearch');
    attr('#tvLanguageSettings','aria-label','settings');
    attr('#tvKeyboard','aria-label','titleSearch');
    attr('#tvShelves','aria-label','chooseTitle');
    attr('#tvMyListToggle','aria-label','myList');
    const guide = document.querySelector('.tv-remote-guide');
    if (guide) guide.textContent =
      '← → ' + tr('chooseTitle') + '  ·  ↑ ↓ ' + tr('changeRow') +
      '  ·  OK ' + tr('select') + '  ·  Back ' + tr('back');
    // CSS direction only for Arabic text; retain the left/right order of the
    // TV remote grid and video transport controls.
    document.querySelector('.tv-locale-panel')?.setAttribute('dir',code === 'ar' ? 'rtl' : 'ltr');
    document.querySelector('.tv-pair-panel')?.setAttribute('dir',code === 'ar' ? 'rtl' : 'ltr');
    document.dispatchEvent(new CustomEvent('zorvi:tv-language', {detail:{language:code}}));
  }
  // Keep TV account pairing display text localized even when the existing
  // sign-in screen updates labels or its countdown. No auth handlers change.
  function translatePairing() {
    const root = document.getElementById('tvPairDialog');
    if (!root) return;
    const label = (selector, key) => {
      const el = root.querySelector(selector);
      if (el && el.textContent !== tr(key)) el.textContent = tr(key);
    };
    label('#tvPairSignIn','signInTV');
    label('#tvPairSignUp','createAccountTV');
    label('#tvPairIntro','pairIntro');
    label('.tv-pair-help','remoteHelp');
    label('#tvPairByPhone','usePhone');
    label('#tvPairTitle','welcome');
    const steps = root.querySelectorAll('.tv-pair-step');
    if (steps[0] && steps[0].textContent !== tr('pairStep1')) steps[0].textContent = tr('pairStep1');
    if (steps[1] && steps[1].textContent !== tr('pairStep2')) steps[1].textContent = tr('pairStep2');
    const expiry = root.querySelector('.tv-pair-expiry');
    if (expiry?.firstChild?.nodeType === 3 && expiry.firstChild.nodeValue !== tr('codeRefresh') + ' ')
      expiry.firstChild.nodeValue = tr('codeRefresh') + ' ';
    for (const [id,key] of [['tvPairEmail','email'],['tvPairPassword','password']]) {
      const field = root.querySelector('label[for="'+id+'"]');
      if (field?.firstChild?.nodeType === 3 && field.firstChild.nodeValue !== tr(key) + ' ')
        field.firstChild.nodeValue = tr(key) + ' ';
    }
    const submit = root.querySelector('#tvPairSubmit');
    if (submit) {
      const create = submit.textContent === dictionary.en.createAccount ||
        submit.textContent === tr('createAccount') ||
        root.querySelector('#tvPairSignUp')?.getAttribute('aria-pressed') === 'true';
      const next = tr(create ? 'createAccount' : 'signIn');
      if (submit.textContent !== next) submit.textContent = next;
    }
    label('#tvPairDirectForm > p','pairSecure');
    const caption = root.querySelector('#tvPairQRCaption');
    if (caption?.textContent === dictionary.en.scanPhone && caption.textContent !== tr('scanPhone'))
      caption.textContent = tr('scanPhone');
    const help = root.querySelector('#tvPairPhoneInstructions');
    const previewUrl = location.host + '/tv/activate';
    if (help && help.textContent.includes('Sign in or register on your phone')) {
      help.textContent = tr('qrInstruction',{url:previewUrl});
    }
    const countdown = root.querySelector('#tvPairCountdown');
    const match = countdown?.textContent.match(/^Next code in (\d+:\d{2})$/);
    if (match) countdown.textContent = tr('nextCode',{time:match[1]});
    const status = root.querySelector('#tvPairMessage');
    if (status) {
      const value = fromEnglish(status.textContent);
      if (value !== status.textContent) status.textContent = value;
    }
  }
  function watchPairing() {
    const dialog = document.getElementById('tvPairDialog');
    if (!dialog || typeof MutationObserver === 'undefined') return;
    const observer = new MutationObserver(translatePairing);
    observer.observe(dialog,{childList:true,subtree:true,characterData:true});
    translatePairing();
  }
  window.ZorviTVLocale = {tr,fromEnglish,apply,getLanguage:()=>code, supported:Object.keys(dictionary)};
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',()=>{apply(code);watchPairing();},{once:true});
  else {apply(code);watchPairing();}
})();