export const fr = {
  brand: {
    name: 'Close',
    accent: 'IA',
    tagline: 'Votre savoir, à portée de main',
  },
  splash: {
    loading: 'Un instant…',
  },

  onboarding: {
    skip: 'Passer',
    next: 'Suivant',
    accept: 'J’accepte',
    pageOf: (page: number, total: number) => `Page ${page} sur ${total}`,
    slides: [
      {
        title: 'Posez vos questions à votre assistant IA',
        body: 'Importez vos PDF et vos images, puis échangez avec notre intelligence artificielle en langage naturel. Elle vous répond à partir des ressources de votre établissement.',
      },
      {
        title: 'Chaque réponse cite ses sources',
        body: 'Touchez une référence pour ouvrir le document à la bonne page et voir le passage qui justifie la réponse. Si l’assistant ne trouve pas de preuve, il vous le dit.',
      },
      {
        title: 'Consultez même sans réseau',
        body: 'Choisissez les espaces à garder sur votre téléphone. Hors ligne, vous retrouvez vos documents, vos conversations et leurs sources.',
      },
    ],
    preview: {
      answerBefore: 'Le délai légal de rétractation est fixé à 14 jours francs ',
      answerMiddle: ', prolongeable si l’information n’a pas été fournie ',
      answerAfter: '.',
      sourceLabel: 'SOURCE [1] · p. 12',
      sourceFile: 'Reglement_interieur.pdf',
    },
    offline: {
      badge: 'Hors ligne',
      storage: 'Stockage local',
      docName: 'Règlement intérieur',
      docState: 'Dispo hors ligne',
    },
    consent: {
      before: 'En continuant, vous acceptez les ',
      terms: 'Conditions d’utilisation',
      middle: ' et la ',
      privacy: 'Confidentialité',
      after: ' de Close IA (usage scolaire encadré, vérification des sources citées).',
    },
    legal: {
      close: 'Fermer',
      terms: {
        title: 'Conditions d’utilisation',
        body: '1. Utilisation de Close IA\nClose IA répond à vos questions à partir des documents de votre établissement et cite ses sources.\n\n2. Vos documents\nVous restez responsable des droits d’utilisation des documents que vous importez.\n\n3. Les réponses de l’assistant\nLes réponses peuvent contenir des erreurs. Vérifiez toujours les sources citées.\n\n4. Votre compte\nVous vous connectez avec votre compte Google d’établissement. Close IA ne stocke jamais votre mot de passe.',
      },
      privacy: {
        title: 'Confidentialité',
        body: 'Ce que Close IA conserve\nVos conversations, leurs références et vos documents importés.\n\nQui peut voir vos données\nLes administrateurs de votre école voient les statistiques et les signalements. Vos réponses ne sont produites qu’à partir des documents auxquels vous avez droit.\n\nDurée de conservation\nVotre historique est conservé 24 mois.\n\nVos demandes\nPour toute demande sur vos données, contactez votre établissement.',
      },
    },
  },

  home: {
    greeting: (name: string) => `Bonjour, ${name}`,
    greetingAnonymous: 'Bonjour',
    ready: 'Vos documents scolaires et votre assistant sont prêts.',
    searchPlaceholder: 'Rechercher un document…',
    searchLabel: 'Rechercher un document',
    filters: 'Filtres',
    glance: 'Votre espace en un coup d’œil',
    documents: 'Documents',
    discussions: 'Discussions',
    offline: 'Hors ligne',
    ask: 'Poser une question à Close IA',
    recent: 'Reprendre rapidement',
    seeAll: 'Tout voir',
    camera: 'Ouvrir l’assistance caméra',
    notifications: 'Notifications',
    profile: 'Ouvrir mon profil',
    menu: 'Menu',
    statLabel: (count: number, label: string) => `${count} ${label.toLowerCase()}`,
  },

  connection: {
    stable: 'Connexion stable',
    unstable: 'Connexion instable',
    offline: 'Hors ligne',
  },

  roles: {
    platform_admin: 'Administrateur plateforme',
    school_admin: 'Administrateur école',
    staff: 'Personnel',
    student: 'Étudiant',
    guest: 'Parent / invité',
  },

  tabs: {
    conversations: 'Conversations',
    spaces: 'Espaces',
    search: 'Recherche',
  },

  destinations: {
    assistanceAR: 'Assistance AR',
    profile: 'Profil',
    search: 'Recherche',
    conversations: 'Conversations',
    offlineSync: 'Hors ligne et synchronisation',
    newConversation: 'Nouvelle conversation',
    notifications: 'Notifications',
  },

  comingSoon: {
    title: 'Bientôt disponible',
    message: 'Cet écran sera disponible dans une prochaine version.',
    back: 'Retour',
  },

  login: {
    title: 'Bienvenue\u00A0!',
    subtitle:
      'Connectez-vous avec votre compte Google d’établissement pour accéder à votre espace.',
    googleButton: 'Se connecter avec Google',
    noAccount: 'Vous n’avez pas de compte\u00A0?',
    contactSchool: 'Contactez votre établissement',
    contactTitle: 'Besoin d’un accès\u00A0?',
    contactMessage:
      'Contactez l’administration de votre établissement : elle créera votre compte et le rattachera à votre école.',
    errors: {
      network:
        'Impossible de joindre le serveur. Vérifiez votre connexion internet puis réessayez.',
      account_not_found:
        'Ce compte Google n’est pas rattaché à une école. Contactez votre établissement pour qu’il crée votre accès.',
      account_suspended: 'Votre compte est suspendu. Contactez votre établissement.',
      domain_not_allowed:
        'Cette adresse n’est pas autorisée. Utilisez votre adresse email d’établissement.',
      session_expired: 'Votre session a expiré. Reconnectez-vous.',
      play_services: 'Google Play Services est indisponible ou obsolète sur cet appareil.',
      google_config:
        'La connexion Google n’est pas correctement configurée pour cette version de l’application (ID client Google ou build natif requis).',
      google_token_invalid:
        'Le jeton Google n’a pas pu être validé par le serveur. Vérifiez votre compte Google puis réessayez.',
      rate_limited: 'Trop de tentatives de connexion. Patientez une minute puis réessayez.',
      server_error:
        'Le serveur a rencontré une erreur ou l’adresse de l’API est incorrecte. Vérifiez le backend puis réessayez.',
      unknown: 'La connexion a échoué. Réessayez.',
    },
  },

  documents: {
    statusLabel: 'Statut',
    loading: 'Chargement des documents',
    empty: 'Aucun document dans cet espace.',
    emptyHint: 'Importez un PDF ou une image pour commencer.',
    emptyHintReadOnly: 'Les documents publiés par votre école apparaîtront ici.',
    retry: 'Réessayer',
    errors: {
      network: 'Impossible de joindre le serveur. Vérifiez votre connexion internet.',
      forbidden: 'Vous n’avez pas accès aux documents de cet espace.',
      unknown: 'Les documents n’ont pas pu être chargés. Réessayez.',
    },
    status: {
      pending: 'En attente',
      ocr: 'Reconnaissance du texte',
      segmenting: 'Découpage',
      indexing: 'Indexation',
      available: 'Disponible',
      error: 'Erreur de traitement',
    },
    importScreen: {
      title: 'Importer un document',
      space: 'Espace\u00A0:',
      back: 'Retour',
      prompt: 'Choisissez d’où provient votre document.',
      sources: {
        file: {
          title: 'Fichier',
          description: 'Un PDF ou une image enregistrés sur votre téléphone',
        },
        gallery: { title: 'Galerie', description: 'Une photo déjà enregistrée' },
        camera: { title: 'Appareil photo', description: 'Photographier un document' },
      },
      sourceSheetTitle: 'Choisir la source',
      cancel: 'Annuler',
      selectedTitle: 'Document sélectionné',
      validFormat: 'Format valide',
      chooseAnother: 'Choisir un autre fichier',
      send: 'Envoyer le document',
      sending: 'Envoi en cours…',
      cancelSend: 'Annuler l’envoi',
      formats: 'Formats acceptés\u00A0: PDF, JPEG, PNG.',
      maxSize: 'Taille maximale\u00A0: {size} Mo par fichier.',
      note: 'Après l’envoi, le document est analysé par le serveur. Son statut apparaît dans la liste\u00A0: en attente, reconnaissance du texte, découpage, indexation, disponible.',
      openSettings: 'Ouvrir les réglages',
      leaveTitle: 'Interrompre l’envoi\u00A0?',
      leaveMessage:
        'Le document n’a pas encore été envoyé en entier. Si vous quittez cet écran, l’envoi sera interrompu.',
      stay: 'Continuer l’envoi',
      leave: 'Quitter',
      errors: {
        file_too_large: 'Ce fichier est trop volumineux. La taille maximale est de {size} Mo.',
        unsupported_format:
          'Ce format n’est pas accepté. Choisissez un PDF, un JPEG ou un PNG.',
        duplicate: 'Ce document existe déjà dans cet espace.',
        network: 'Envoi impossible. Vérifiez votre connexion internet puis réessayez.',
        forbidden: 'Vous n’avez pas le droit d’ajouter des documents dans cet espace.',
        camera_denied:
          'L’accès à l’appareil photo a été refusé. Vous pouvez l’activer dans les réglages de votre téléphone.',
        unknown: 'L’envoi a échoué. Réessayez.',
      },
    },
  },

   spaces: {
    title: 'Mes espaces',
    subtitle: (count: number) =>
      count <= 1 ? `${count} espace disponible` : `${count} espaces disponibles`,
    subtitleLoading: 'Chargement…',
    menu: 'Menu',
    signOutTitle: 'Se déconnecter',
    signOutMessage: 'Voulez-vous vraiment vous déconnecter\u00A0?',
    signOutAction: 'Se déconnecter',
    cancel: 'Annuler',
    documentsCount: (count: number) => (count === 1 ? '1 document' : `${count} documents`),
    processing: (count: number) => `${count} en traitement`,
    emptyTitle: 'Pas d’espaces dans votre école',
    emptyMessage:
      'Les espaces documentaires de votre établissement apparaîtront ici dès qu’ils seront publiés.',
    notFound: 'Cet espace n’existe plus.',
    loadError: 'Impossible de charger vos données. Réessayez.',
    retry: 'Réessayer',
    errors: {
      network: 'Connexion impossible. Vérifiez votre réseau et réessayez.',
      forbidden: 'Votre compte n’a pas accès à ces espaces. Contactez votre école.',
      unknown: 'Impossible de charger vos espaces. Réessayez.',
    },
    language: {
      fr: 'Français',
      en: 'Anglais',
    },
    visibility: {
      school: 'École',
      private: 'Privé',
    },
    detail: {
      importAction: 'Importer',
      back: 'Retour aux espaces',
    },
  },
} as const;