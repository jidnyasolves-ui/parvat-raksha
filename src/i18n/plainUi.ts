import type { LanguageCode } from '../types/parvatraksha';

export interface PlainUiStrings {
  nav: {
    dashboard: string;
    prediction: string;
    map: string;
    satellite: string;
    rainfall: string;
    history: string;
    alerts: string;
    vulnerability: string;
    community: string;
    research: string;
    emergency: string;
    reports: string;
    settings: string;
    admin: string;
  };
  riskGuide: {
    title: string;
    lowDesc: string;
    moderateDesc: string;
    highDesc: string;
    veryHighDesc: string;
    systemNote: string;
  };
  home: {
    heroTitle: string;
    heroSubtitle: string;
    reportBtn: string;
    openMapBtn: string;
    staySafeBtn: string;
    kpiRainTitle: string;
    kpiRainSub: string;
    kpiRiskNearTitle: string;
    kpiRiskNearSub: string;
    kpiAttentionTitle: string;
    kpiAttentionSub: string;
    kpiWarningsTitle: string;
    kpiWarningsSub: string;
    dataUnavailable: string;
    areasTitle: string;
    areasSub: string;
    latestWarningsTitle: string;
    noLiveWarnings: string;
    rainfallTrendTitle: string;
    rainfallTrendSub: string;
    recentReportsTitle: string;
    noReportsYet: string;
    checkRiskLink: string;
    colArea: string;
    colRisk: string;
    colRainToday: string;
    colUpdated: string;
  };
  map: {
    title: string;
    subtitle: string;
    findMyLocation: string;
    findingLocation: string;
    nearestArea: string;
    locationError: string;
    howDangerous: string;
    moreLikelyNote: string;
    rainfallToday: string;
    past3Days: string;
    checkSatellite: string;
    checkAreaRisk: string;
  };
  alerts: {
    whereLabel: string;
    whatLabel: string;
    whyLabel: string;
    doLabel: string;
    updatedLabel: string;
    officialLabel: string;
    modelLabel: string;
    adminLabel: string;
    demoLabel: string;
    tabLive: string;
    tabInbox: string;
    tabRules: string;
    tabDemo: string;
  };
  staySafe: {
    title: string;
    subtitle: string;
    callEmergency: string;
    viewFullGuide: string;
    beforeTitle: string;
    beforeItems: string[];
    signsTitle: string;
    signsItems: string[];
    duringTitle: string;
    duringItems: string[];
    helpTitle: string;
    helpItems: string[];
  };
  report: {
    buttonLabel: string;
    simpleSubtitle: string;
  };
}

const EN_PLAIN: PlainUiStrings = {
  nav: {
    dashboard: 'Home',
    prediction: 'Check Area Risk',
    map: 'Risk Map',
    satellite: 'Satellite Images',
    rainfall: 'Rainfall',
    history: 'Past Landslides',
    alerts: 'Warnings',
    vulnerability: 'Nearby Places',
    community: 'Report a Landslide',
    research: 'Research & Tech',
    emergency: 'Stay Safe & Help',
    reports: 'Downloads',
    settings: 'Settings',
    admin: 'Admin Console',
  },
  riskGuide: {
    title: 'How to Read Risk Colours',
    lowDesc: 'Conditions are currently less concerning.',
    moderateDesc: 'Stay alert.',
    highDesc: 'Be careful and avoid risky slopes.',
    veryHighDesc: 'Follow official warnings and move to safety if instructed.',
    systemNote: 'These are system risk categories, not guaranteed predictions.',
  },
  home: {
    heroTitle: 'Landslide Safety & Risk Near You',
    heroSubtitle: 'Check today’s rainfall, see areas where landslides are more likely, read verified warnings, and know how to stay safe across Northeast India.',
    reportBtn: 'Report a Landslide',
    openMapBtn: 'Open Risk Map',
    staySafeBtn: 'Stay Safe Guide',
    kpiRainTitle: 'Today’s Rainfall',
    kpiRainSub: 'Average across monitored stations',
    kpiRiskNearTitle: 'Landslide Risk Near You',
    kpiRiskNearSub: 'Based on latest available weather data',
    kpiAttentionTitle: 'Areas Needing Attention',
    kpiAttentionSub: 'Moderate, High, or Very High risk zones',
    kpiWarningsTitle: 'Latest Verified Warnings',
    kpiWarningsSub: 'Active live advisories (demo excluded)',
    dataUnavailable: 'Data unavailable',
    areasTitle: 'Areas That Need Attention',
    areasSub: 'Tap any area to check its details and computer-based risk estimate.',
    latestWarningsTitle: 'Latest Verified Warnings',
    noLiveWarnings: 'No active warnings right now. Always follow official district announcements during heavy rain.',
    rainfallTrendTitle: 'Rainfall Trend (Past 14 Days)',
    rainfallTrendSub: 'Daily rainfall (mm) compared with the 65 mm caution line',
    recentReportsTitle: 'Recent Community Reports',
    noReportsYet: 'No live community reports submitted yet. Tap “Report a Landslide” if you see cracks, falling rocks, or blocked roads.',
    checkRiskLink: 'Check Details',
    colArea: 'Area',
    colRisk: 'Risk Level',
    colRainToday: 'Rainfall Today',
    colUpdated: 'Last Updated',
  },
  map: {
    title: 'Simple Landslide Risk Map',
    subtitle: 'Choose your state and district, tap “Find My Location”, or tap any marker to understand local landslide risk.',
    findMyLocation: 'Find My Location',
    findingLocation: 'Finding location…',
    nearestArea: 'Nearest monitored area: {{name}} (~{{km}} km)',
    locationError: 'Location access is turned off or unavailable. Please pick your state and district at the top.',
    howDangerous: 'How dangerous is this area?',
    moreLikelyNote: 'Areas where landslides are more likely (steep slope / past slides):',
    rainfallToday: 'Today’s rainfall',
    past3Days: 'Past 3 days',
    checkSatellite: 'Check Satellite Images',
    checkAreaRisk: 'How Dangerous Is This Area?',
  },
  alerts: {
    whereLabel: 'Where is the risk?',
    whatLabel: 'What is happening?',
    whyLabel: 'Why is this area at risk?',
    doLabel: 'What should people do?',
    updatedLabel: 'Last updated',
    officialLabel: 'Official Agency Warning',
    modelLabel: 'Computer-Based Risk Estimate',
    adminLabel: 'Admin Safety Notice',
    demoLabel: 'Demo Example (Not Live)',
    tabLive: 'Live Warnings',
    tabInbox: 'My Messages',
    tabRules: 'Rules & Data Status',
    tabDemo: 'Demo Examples',
  },
  staySafe: {
    title: 'Stay Safe from Landslides',
    subtitle: 'Simple steps anyone can follow before heavy rain, when spotting warning signs, and during a landslide.',
    callEmergency: 'Call 112 (Emergency)',
    viewFullGuide: 'Full Stay Safe Guide',
    beforeTitle: 'Before Heavy Rainfall',
    beforeItems: [
      'Clear blocked drains around your home, yard, and hillside paths.',
      'Save emergency numbers (112, 1070, 1077) on your phone and keep a torch ready.',
      'Check safe higher ground and shelters announced by your district office.',
    ],
    signsTitle: 'Warning Signs of a Possible Landslide',
    signsItems: [
      'New cracks on roads, walls, retaining structures, or hillsides.',
      'Trees, fences, or electric poles suddenly tilting or leaning.',
      'Water turning suddenly muddy or new springs bursting from slopes.',
      'Unusual rumbling, cracking stones, or knocking sounds at night.',
    ],
    duringTitle: 'During a Landslide',
    duringItems: [
      'Move calmly away from the moving soil or rock path toward higher, stable ground.',
      'Stay extra alert during heavy night rain when dangers are hard to see.',
      'Avoid driving or walking near steep road cuts, blocked culverts, or loose boulders.',
    ],
    helpTitle: 'Where to Find Emergency Help',
    helpItems: [
      'Call 112 for Police, Fire, or Ambulance anywhere in India (24×7).',
      'Call 1070 (State) or 1077 (District) Disaster Control Room for landslide help.',
      'Follow official instructions from your local SDMA, District Collector, or Police.',
    ],
  },
  report: {
    buttonLabel: 'Report a Landslide',
    simpleSubtitle: 'See cracks, falling rocks, mudslides, or a blocked road? Share a photo, location, and short note to help your community.',
  },
};

export const PLAIN_UI: Record<LanguageCode, PlainUiStrings> = {
  en: EN_PLAIN,
  hi: {
    nav: {
      dashboard: 'होम',
      prediction: 'क्षेत्र का जोखिम जाँचें',
      map: 'जोखिम नक्शा',
      satellite: 'सैटेलाइट तस्वीरें',
      rainfall: 'बारिश',
      history: 'पिछले भूस्खलन',
      alerts: 'चेतावनियाँ',
      vulnerability: 'आस-पास के स्थान',
      community: 'भूस्खलन की सूचना दें',
      research: 'शोध व तकनीकी जानकारी',
      emergency: 'सुरक्षा और मदद',
      reports: 'डाउनलोड',
      settings: 'सेटिंग्स',
      admin: 'एडमिन पैनल',
    },
    riskGuide: {
      title: 'जोखिम रंगों का मतलब समझें',
      lowDesc: 'फिलहाल स्थिति कम चिंताजनक है।',
      moderateDesc: 'सतर्क रहें।',
      highDesc: 'सावधान रहें और खतरनाक ढलानों से बचें।',
      veryHighDesc: 'सरकारी चेतावनियों का पालन करें और निर्देश होने पर सुरक्षित स्थान पर जाएँ।',
      systemNote: 'ये सिस्टम की जोखिम श्रेणियाँ हैं, पक्की भविष्यवाणी नहीं।',
    },
    home: {
      heroTitle: 'आपके क्षेत्र में भूस्खलन जोखिम और सुरक्षा',
      heroSubtitle: 'आज की बारिश देखें, जानें कि किन इलाकों में भूस्खलन की संभावना अधिक है, सत्यापित चेतावनियाँ पढ़ें और सुरक्षित रहने के उपाय जानें।',
      reportBtn: 'भूस्खलन की सूचना दें',
      openMapBtn: 'जोखिम नक्शा खोलें',
      staySafeBtn: 'सुरक्षा गाइड',
      kpiRainTitle: 'आज की बारिश',
      kpiRainSub: 'निगरानी केंद्रों का औसत',
      kpiRiskNearTitle: 'आपके पास भूस्खलन जोखिम',
      kpiRiskNearSub: 'ताज़ा उपलब्ध मौसम जानकारी पर आधारित',
      kpiAttentionTitle: 'ध्यान देने योग्य क्षेत्र',
      kpiAttentionSub: 'मध्यम, उच्च या अति उच्च जोखिम वाले स्थान',
      kpiWarningsTitle: 'ताज़ा सत्यापित चेतावनियाँ',
      kpiWarningsSub: 'सक्रिय लाइव सूचनाएँ (डेमो अलग)',
      dataUnavailable: 'डेटा उपलब्ध नहीं है',
      areasTitle: 'ध्यान देने योग्य क्षेत्र',
      areasSub: 'विवरण और कंप्यूटर-आधारित जोखिम अनुमान देखने के लिए किसी भी स्थान पर टैप करें।',
      latestWarningsTitle: 'ताज़ा सत्यापित चेतावनियाँ',
      noLiveWarnings: 'अभी कोई सक्रिय चेतावनी नहीं है। भारी बारिश में जिला प्रशासन की सूचनाओं का पालन करें।',
      rainfallTrendTitle: 'पिछले 14 दिनों की बारिश',
      rainfallTrendSub: 'रोज़ाना बारिश (मिमी) और 65 मिमी सावधानी सीमा',
      recentReportsTitle: 'हाल की जन-रिपोर्ट',
      noReportsYet: 'अभी कोई लाइव रिपोर्ट नहीं भेजी गई है। दरार, गिरते पत्थर या बंद सड़क दिखने पर “भूस्खलन की सूचना दें” दबाएँ।',
      checkRiskLink: 'विवरण देखें',
      colArea: 'क्षेत्र',
      colRisk: 'जोखिम स्तर',
      colRainToday: 'आज की बारिश',
      colUpdated: 'आखिरी अपडेट',
    },
    map: {
      title: 'सरल भूस्खलन जोखिम नक्शा',
      subtitle: 'अपना राज्य व जिला चुनें, “मेरा स्थान खोजें” दबाएँ, या किसी बिंदु पर टैप करें।',
      findMyLocation: 'मेरा स्थान खोजें',
      findingLocation: 'स्थान खोजा जा रहा है…',
      nearestArea: 'सबसे नज़दीकी निगरानी क्षेत्र: {{name}} (~{{km}} किमी)',
      locationError: 'लोकेशन बंद या अनुपलब्ध है। कृपया ऊपर से अपना राज्य और जिला चुनें।',
      howDangerous: 'यह क्षेत्र कितना खतरनाक है?',
      moreLikelyNote: 'जहाँ भूस्खलन की संभावना अधिक है (खड़ी ढलान / पुराने मामले):',
      rainfallToday: 'आज की बारिश',
      past3Days: 'पिछले 3 दिन',
      checkSatellite: 'सैटेलाइट तस्वीरें देखें',
      checkAreaRisk: 'यह क्षेत्र कितना खतरनाक है?',
    },
    alerts: {
      whereLabel: 'जोखिम कहाँ है?',
      whatLabel: 'क्या हो रहा है?',
      whyLabel: 'यह क्षेत्र जोखिम में क्यों है?',
      doLabel: 'लोगों को क्या करना चाहिए?',
      updatedLabel: 'आखिरी अपडेट',
      officialLabel: 'सरकारी विभाग की चेतावनी',
      modelLabel: 'कंप्यूटर-आधारित जोखिम अनुमान',
      adminLabel: 'एडमिन सुरक्षा सूचना',
      demoLabel: 'डेमो उदाहरण (लाइव नहीं)',
      tabLive: 'लाइव चेतावनियाँ',
      tabInbox: 'मेरे संदेश',
      tabRules: 'नियम और डेटा स्थिति',
      tabDemo: 'डेमो उदाहरण',
    },
    staySafe: {
      title: 'भूस्खलन से सुरक्षित रहें',
      subtitle: 'भारी बारिश से पहले, खतरे के संकेत दिखने पर और भूस्खलन के समय अपनाने के सरल उपाय।',
      callEmergency: '112 पर कॉल करें',
      viewFullGuide: 'पूरी सुरक्षा गाइड',
      beforeTitle: 'भारी बारिश से पहले क्या करें',
      beforeItems: [
        'घर और ढलान के आस-पास की बंद नालियाँ साफ रखें ताकि पानी जमा न हो।',
        'आपातकालीन नंबर (112, 1070, 1077) फोन में सेव रखें और टॉर्च तैयार रखें।',
        'जिला प्रशासन द्वारा बताए गए सुरक्षित स्थान और आश्रय पहले से जानें।',
      ],
      signsTitle: 'भूस्खलन के संभावित संकेत',
      signsItems: [
        'सड़क, दीवार, रिटेनिंग वॉल या पहाड़ी ढलान पर नई दरारें दिखना।',
        'पेड़, बाड़ या बिजली के खंभों का अचानक झुकना।',
        'पानी का अचानक गंदा/मिट्टी वाला होना या ढलान से नया झरना फूटना।',
        'रात में अजीब गड़गड़ाहट या पत्थर खिसकने की आवाज़ आना।',
      ],
      duringTitle: 'भूस्खलन के दौरान क्या करें',
      duringItems: [
        'खिसकती मिट्टी या पत्थरों के रास्ते से दूर ऊँची और सुरक्षित जगह पर जाएँ।',
        'रात की तेज़ बारिश में विशेष रूप से सतर्क रहें।',
        'खड़ी चट्टानों, भरी पुलियों और गिरते पत्थरों वाले रास्तों पर न जाएँ।',
      ],
      helpTitle: 'आपातकालीन मदद कहाँ मिलेगी',
      helpItems: [
        'पुलिस, दमकल या एम्बुलेंस के लिए पूरे भारत में 112 डायल करें (24×7)।',
        'आपदा नियंत्रण कक्ष के लिए 1070 (राज्य) या 1077 (जिला) पर कॉल करें।',
        'स्थानीय SDMA, जिला अधिकारी या पुलिस के निर्देशों का पालन करें।',
      ],
    },
    report: {
      buttonLabel: 'भूस्खलन की सूचना दें',
      simpleSubtitle: 'दरार, गिरते पत्थर या बंद सड़क दिखे? फोटो, स्थान और जानकारी साझा करें।',
    },
  },
  mr: {
    nav: {
      dashboard: 'होम',
      prediction: 'धोका तपासा',
      map: 'जोखीम नकाशा',
      satellite: 'उपग्रह प्रतिमा',
      rainfall: 'पाऊस',
      history: 'मागील दरडी',
      alerts: 'इशारे',
      vulnerability: 'जवळची ठिकाणे',
      community: 'दरड कोसळल्याची तक्रार करा',
      research: 'संशोधन व तांत्रिक माहिती',
      emergency: 'सुरक्षित राहा व मदत',
      reports: 'डाउनलोड्स',
      settings: 'सेटिंग्ज',
      admin: 'अ‍ॅडमिन कक्ष',
    },
    riskGuide: {
      title: 'धोका रंगांचा अर्थ',
      lowDesc: 'सध्याची परिस्थिती कमी चिंताजनक आहे.',
      moderateDesc: 'सतर्क राहा.',
      highDesc: 'काळजी घ्या आणि धोकादायक उतारांवर जाऊ नका.',
      veryHighDesc: 'सरकारी इशाऱ्यांचे पालन करा आणि सूचना असल्यास सुरक्षित ठिकाणी जा.',
      systemNote: 'या सिस्टमच्या जोखीम श्रेणी आहेत, निश्चित अंदाज नाहीत.',
    },
    home: {
      heroTitle: 'तुमच्या भागातील दरडीचा धोका व सुरक्षा',
      heroSubtitle: 'आजचा पाऊस पहा, दरड कोसळण्याची शक्यता असलेली ठिकाणे तपासा आणि सुरक्षित राहण्याचे सोपे उपाय जाणून घ्या.',
      reportBtn: 'दरड कोसळल्याची तक्रार करा',
      openMapBtn: 'जोखीम नकाशा पहा',
      staySafeBtn: 'सुरक्षा मार्गदर्शन',
      kpiRainTitle: 'आजचा पाऊस',
      kpiRainSub: 'निरीक्षण केंद्रांची सरासरी',
      kpiRiskNearTitle: 'तुमच्या जवळचा धोका',
      kpiRiskNearSub: 'उपलब्ध हवामान माहितीवर आधारित',
      kpiAttentionTitle: 'लक्ष देण्याची गरज असलेली ठिकाणे',
      kpiAttentionSub: 'मध्यम, उच्च किंवा अति उच्च धोका क्षेत्रे',
      kpiWarningsTitle: 'ताजे सत्यापित इशारे',
      kpiWarningsSub: 'सक्रिय थेट सूचना (डेमो वेगळे)',
      dataUnavailable: 'डेटा उपलब्ध नाही',
      areasTitle: 'लक्ष देण्याची गरज असलेली ठिकाणे',
      areasSub: 'तपशील आणि संगणक-आधारित अंदाज पाहण्यासाठी ठिकाणावर टॅप करा.',
      latestWarningsTitle: 'ताजे सत्यापित इशारे',
      noLiveWarnings: 'सध्या कोणताही सक्रिय इशारा नाही. मुसळधार पावसात जिल्हा प्रशासनाच्या सूचना पाळा.',
      rainfallTrendTitle: 'गेल्या १४ दिवसांचा पाऊस',
      rainfallTrendSub: 'दैनिक पाऊस (मिमी) आणि ६५ मिमी सावधगिरी रेषा',
      recentReportsTitle: 'अलीकडील नागरिक अहवाल',
      noReportsYet: 'अद्याप कोणताही अहवाल आलेला नाही. भेगा, दगड पडणे किंवा रस्ता बंद दिसल्यास तक्रार नोंदवा.',
      checkRiskLink: 'तपशील पहा',
      colArea: 'परिसर',
      colRisk: 'धोका पातळी',
      colRainToday: 'आजचा पाऊस',
      colUpdated: 'शेवटचे अपडेट',
    },
    map: {
      title: 'सोपा दरड धोका नकाशा',
      subtitle: 'राज्य व जिल्हा निवडा, “माझे स्थान शोधा” दाबा किंवा बिंदूवर टॅप करा.',
      findMyLocation: 'माझे स्थान शोधा',
      findingLocation: 'स्थान शोधत आहे…',
      nearestArea: 'जवळचे निरीक्षण ठिकाण: {{name}} (~{{km}} किमी)',
      locationError: 'लोकेशन बंद किंवा अनुपलब्ध आहे. कृपया वरून राज्य आणि जिल्हा निवडा.',
      howDangerous: 'हा परिसर किती धोकादायक आहे?',
      moreLikelyNote: 'दरड कोसळण्याची शक्यता अधिक असलेली ठिकाणे:',
      rainfallToday: 'आजचा पाऊस',
      past3Days: 'गेले ३ दिवस',
      checkSatellite: 'उपग्रह प्रतिमा पहा',
      checkAreaRisk: 'हा परिसर किती धोकादायक आहे?',
    },
    alerts: {
      whereLabel: 'धोका कुठे आहे?',
      whatLabel: 'काय घडत आहे?',
      whyLabel: 'हा भाग धोक्यात का आहे?',
      doLabel: 'लोकांनी काय करावे?',
      updatedLabel: 'शेवटचे अपडेट',
      officialLabel: 'अधिकृत शासकीय इशारा',
      modelLabel: 'संगणक-आधारित अंदाज',
      adminLabel: 'अ‍ॅडमिन सूचना',
      demoLabel: 'डेमो उदाहरण (थेट नाही)',
      tabLive: 'थेट इशारे',
      tabInbox: 'माझे संदेश',
      tabRules: 'नियम व डेटा स्थिती',
      tabDemo: 'डेमो उदाहरणे',
    },
    staySafe: {
      title: 'दरडीपासून सुरक्षित राहा',
      subtitle: 'मुसळधार पावसापूर्वी, धोक्याची लक्षणे दिसल्यावर आणि दरड कोसळताना घ्यावयाची काळजी.',
      callEmergency: '112 वर कॉल करा',
      viewFullGuide: 'पूर्ण सुरक्षा मार्गदर्शक',
      beforeTitle: 'मुसळधार पावसापूर्वी',
      beforeItems: [
        'घरासभोवतालच्या व उतारावरील नाल्या साफ ठेवा.',
        'आपत्कालीन क्रमांक (112, 1070, 1077) फोनमध्ये सेव्ह ठेवा आणि टॉर्च जवळ ठेवा.',
        'जिल्हा प्रशासनाने सांगितलेली सुरक्षित निवारा ठिकाणे आधीच जाणून घ्या.',
      ],
      signsTitle: 'संभाव्य धोक्याची लक्षणे',
      signsItems: [
        'रस्ते, भिंती किंवा उतारावर नवीन भेगा दिसणे.',
        'झाडे किंवा विजेचे खांब अचानक झुकणे.',
        'पाणी अचानक गढूळ होणे किंवा उतारावरून नवीन झरा फुटणे.',
        'रात्री गूढ गडगडाट किंवा दगड सरकण्याचा आवाज येणे.',
      ],
      duringTitle: 'दरड कोसळताना',
      duringItems: [
        'माती व दगडांच्या मार्गापासून दूर उंच सुरक्षित ठिकाणी जा.',
        'रात्रीच्या जोरदार पावसात विशेष काळजी घ्या.',
        'धोकादायक वळणे, पूल आणि दगड पडलेल्या रस्त्यांपासून दूर राहा.',
      ],
      helpTitle: 'तातडीची मदत कुठे मिळेल',
      helpItems: [
        'पोलीस, अग्निशमन किंवा रुग्णवाहिकेसाठी 112 डायल करा (24×7).',
        'आपत्ती नियंत्रण कक्षासाठी 1070 (राज्य) किंवा 1077 (जिल्हा) वर कॉल करा.',
        'स्थानिक SDMA आणि पोलिसांच्या अधिकृत सूचना पाळा.',
      ],
    },
    report: {
      buttonLabel: 'दरड कोसळल्याची तक्रार करा',
      simpleSubtitle: 'भेगा, दगड पडणे किंवा रस्ता बंद दिसला? फोटो आणि स्थान पाठवा.',
    },
  },
  as: {
    nav: {
      dashboard: 'মূল পৃষ্ঠা',
      prediction: 'বিপদ পৰীক্ষা কৰক',
      map: 'বিপদৰ মানচিত্ৰ',
      satellite: 'উপগ্ৰহৰ ছবি',
      rainfall: 'বৰষুণ',
      history: 'আগৰ ভূমিস্খলন',
      alerts: 'সতৰ্কবাৰ্তা',
      vulnerability: 'ওচৰৰ ঠাইবোৰ',
      community: 'ভূমিস্খলনৰ খবৰ দিয়ক',
      research: 'গৱেষণা ও প্ৰযুক্তি',
      emergency: 'সুৰক্ষিত থাকক ও সহায়',
      reports: 'ডাউনলোড',
      settings: 'ছেটিংছ',
      admin: 'প্ৰশাসক পেনেল',
    },
    riskGuide: {
      title: 'বিপদৰ ৰঙবোৰৰ অৰ্থ',
      lowDesc: 'বৰ্তমান অৱস্থা কম চিন্তাজনক।',
      moderateDesc: 'সতৰ্ক থাকক।',
      highDesc: 'সাৱধান থাকক আৰু বিপদজনক ঢালৰ পৰা আঁতৰি থাকক।',
      veryHighDesc: 'চৰকাৰী সতৰ্কবাৰ্তা মানি চলক আৰু নিৰ্দেশ পালে সুৰক্ষিত ঠাইলৈ যাওক।',
      systemNote: 'এইবোৰ চিষ্টেমৰ বিপদৰ শ্ৰেণীহে, নিশ্চিত পূৰ্বানুমান নহয়।',
    },
    home: {
      heroTitle: 'আপোনাৰ অঞ্চলত ভূমিস্খলনৰ বিপদ আৰু সুৰক্ষা',
      heroSubtitle: 'আজিৰ বৰষুণ চাওক, কোনবোৰ ঠাইত ভূমিস্খলনৰ সম্ভাৱনা বেছি জানক আৰু সুৰক্ষিত থাকিবলৈ কি কৰিব পঢ়ক।',
      reportBtn: 'ভূমিস্খলনৰ খবৰ দিয়ক',
      openMapBtn: 'মানচিত্ৰ চাওক',
      staySafeBtn: 'সুৰক্ষাৰ নিৰ্দেশনা',
      kpiRainTitle: 'আজিৰ বৰষুণ',
      kpiRainSub: 'নিৰীক্ষণ কেন্দ্ৰৰ গড়',
      kpiRiskNearTitle: 'আপোনাৰ ওচৰৰ বিপদ',
      kpiRiskNearSub: 'শেহতীয়া বতৰ তথ্যৰ ওপৰত আধাৰিত',
      kpiAttentionTitle: 'মনোযোগ দিয়া প্ৰয়োজনীয় ঠাই',
      kpiAttentionSub: 'মধ্যম, উচ্চ বা অতি উচ্চ বিপদৰ এলেকা',
      kpiWarningsTitle: 'শেহতীয়া নিশ্চিত সতৰ্কবাৰ্তা',
      kpiWarningsSub: 'সক্ৰিয় সতৰ্কবাৰ্তা (ডেমো পৃথক)',
      dataUnavailable: 'তথ্য উপলব্ধ নহয়',
      areasTitle: 'মনোযোগ দিয়া প্ৰয়োজনীয় ঠাইবোৰ',
      areasSub: 'বিস্তাৰিত তথ্য চাবলৈ যিকোনো ঠাইত টিপক।',
      latestWarningsTitle: 'শেহতীয়া নিশ্চিত সতৰ্কবাৰ্তা',
      noLiveWarnings: 'বৰ্তমান কোনো সক্ৰিয় সতৰ্কবাৰ্তা নাই। ডাঙৰ বৰষুণত জিলা প্ৰশাসনৰ নিৰ্দেশ মানি চলক।',
      rainfallTrendTitle: 'যোৱা ১৪ দিনৰ বৰষুণ',
      rainfallTrendSub: 'দৈনিক বৰষুণ (মিমি) আৰু ৬৫ মিমি সাৱধানতা সীমা',
      recentReportsTitle: 'শেহতীয়া ৰাইজৰ খবৰ',
      noReportsYet: 'এতিয়ালৈ কোনো খবৰ অহা নাই। ফাট, শিল পৰা বা ৰাস্তা বন্ধ দেখিলে খবৰ দিয়ক।',
      checkRiskLink: 'বিস্তাৰিত চাওক',
      colArea: 'অঞ্চল',
      colRisk: 'বিপদৰ স্তৰ',
      colRainToday: 'আজিৰ বৰষুণ',
      colUpdated: 'শেষ আপডেট',
    },
    map: {
      title: 'সহজ ভূমিস্খলন মানচিত্ৰ',
      subtitle: 'ৰাজ্য ও জিলা বাছনি কৰক, “মোৰ ঠাই বিচাৰক” টিপক বা চিহ্নত ক্লিক কৰক।',
      findMyLocation: 'মোৰ ঠাই বিচাৰক',
      findingLocation: 'ঠাই বিচাৰি আছে…',
      nearestArea: 'ওচৰৰ নিৰীক্ষণ অঞ্চল: {{name}} (~{{km}} কিমি)',
      locationError: 'লোকেশ্যন পোৱা নগ’ল। অনুগ্ৰহ কৰি ওপৰত ৰাজ্য আৰু জিলা বাছনি কৰক।',
      howDangerous: 'এই ঠাইখন কিমান বিপদজনক?',
      moreLikelyNote: 'য’ত ভূমিস্খলনৰ সম্ভাৱনা বেছি:',
      rainfallToday: 'আজিৰ বৰষুণ',
      past3Days: 'যোৱা ৩ দিন',
      checkSatellite: 'উপগ্ৰহৰ ছবি চাওক',
      checkAreaRisk: 'এই ঠাইখন কিমান বিপদজনক?',
    },
    alerts: {
      whereLabel: 'বিপদ ক’ত আছে?',
      whatLabel: 'কি হৈ আছে?',
      whyLabel: 'এই অঞ্চলত বিপদ কিয়?',
      doLabel: 'মানুহে কি কৰা উচিত?',
      updatedLabel: 'শেষ আপডেট',
      officialLabel: 'চৰকাৰী সতৰ্কবাৰ্তা',
      modelLabel: 'কম্পিউটাৰ-আধাৰিত অনুমান',
      adminLabel: 'প্ৰশাসকৰ জাননী',
      demoLabel: 'ডেমো উদাহৰণ (লাইভ নহয়)',
      tabLive: 'সক্ৰিয় সতৰ্কবাৰ্তা',
      tabInbox: 'মোৰ বাৰ্তা',
      tabRules: 'নিয়ম ও তথ্য অৱস্থা',
      tabDemo: 'ডেমো উদাহৰণ',
    },
    staySafe: {
      title: 'ভূমিস্খলনৰ পৰা সুৰক্ষিত থাকক',
      subtitle: 'ডাঙৰ বৰষুণৰ আগতে, বিপদৰ লক্ষণ দেখিলে আৰু ভূমিস্খলনৰ সময়ত কৰিবলগীয়া সহজ কাম।',
      callEmergency: '112 ত ফোন কৰক',
      viewFullGuide: 'সম্পূৰ্ণ সুৰক্ষা নিৰ্দেশনা',
      beforeTitle: 'ডাঙৰ বৰষুণৰ আগতে',
      beforeItems: [
        'ঘৰ আৰু ঢালৰ নলা-নৰ্দমাবোৰ পৰিষ্কাৰ কৰি ৰাখক।',
        'জৰুৰী নম্বৰ (112, 1070, 1077) ফোনত সংৰক্ষণ কৰক।',
        'জিলা প্ৰশাসনে জনোৱা সুৰক্ষিত আশ্ৰয়স্থান আগতীয়াকৈ জানি ৰাখক।',
      ],
      signsTitle: 'সম্ভাৱ্য ভূমিস্খলনৰ লক্ষণ',
      signsItems: [
        'ৰাস্তা, দেৱাল বা পাহাৰৰ ঢালত নতুন ফাট দেখা।',
        'গছ বা বিজুলী খুঁটা হালি যোৱা।',
        'পানী হঠাৎ বোকাময় হোৱা বা নতুন নিজৰা ওলোৱা।',
        'ৰাতি গৰগৰনি বা শিল খহি পৰাৰ শব্দ শুনা।',
      ],
      duringTitle: 'ভূমিস্খলনৰ সময়ত',
      duringItems: [
        'মাটি বা শিল পৰা পথৰ পৰা আঁতৰি ওখ সুৰক্ষিত ঠাইলৈ যাওক।',
        'ৰাতিৰ ডাঙৰ বৰষুণত বেছি সাৱধান থাকক।',
        'থিয় পাহাৰ, বন্ধ দলং বা শিল পৰা ৰাস্তাৰে নযাব।',
      ],
      helpTitle: 'জৰুৰী সহায় ক’ত পাব',
      helpItems: [
        'আৰক্ষী, অগ্নিনিৰ্বাপক বা এম্বুলেন্সৰ বাবে 112 ত ফোন কৰক (24×7)।',
        'দুৰ্যোগ নিয়ন্ত্ৰণ কক্ষৰ বাবে 1070 বা 1077 ত যোগাযোগ কৰক।',
        'স্থানীয় SDMA আৰু আৰক্ষীৰ নিৰ্দেশ মানি চলক।',
      ],
    },
    report: {
      buttonLabel: 'ভূমিস্খলনৰ খবৰ দিয়ক',
      simpleSubtitle: 'ফাট, শিল পৰা বা ৰাস্তা বন্ধ দেখিলে ফটো আৰু স্থান পঠিয়াওক।',
    },
  },
  ne: {
    nav: {
      dashboard: 'होम',
      prediction: 'जोखिम जाँच्नुहोस्',
      map: 'जोखिम नक्सा',
      satellite: 'उपग्रह तस्बिर',
      rainfall: 'वर्षा',
      history: 'पुराना पहिराहरू',
      alerts: 'चेतावनीहरू',
      vulnerability: 'नजिकका ठाउँहरू',
      community: 'पहिरोको रिपोर्ट गर्नुहोस्',
      research: 'अनुसन्धान र प्रविधि',
      emergency: 'सुरक्षित रहनुहोस् र मद्दत',
      reports: 'डाउनलोड',
      settings: 'सेटिङ',
      admin: 'प्रशासक प्यानल',
    },
    riskGuide: {
      title: 'जोखिम रङहरूको अर्थ',
      lowDesc: 'अहिले अवस्था कम चिन्ताजनक छ।',
      moderateDesc: 'सतर्क रहनुहोस्।',
      highDesc: 'सावधान रहनुहोस् र जोखिमपूर्ण भिरालोबाट टाढा रहनुहोस्।',
      veryHighDesc: 'सरकारी चेतावनी मान्नुहोस् र निर्देशन आएमा सुरक्षित स्थानमा जानुहोस्।',
      systemNote: 'यी प्रणालीका जोखिम श्रेणीहरू मात्र हुन्, पक्का भविष्यवाणी होइनन्।',
    },
    home: {
      heroTitle: 'तपाईंको क्षेत्रमा पहिरोको जोखिम र सुरक्षा',
      heroSubtitle: 'आजको वर्षा हेर्नुहोस्, पहिरो जाने सम्भावना भएका क्षेत्र थाहा पाउनुहोस् र सुरक्षित रहने तरिका जान्नुहोस्।',
      reportBtn: 'पहिरोको रिपोर्ट गर्नुहोस्',
      openMapBtn: 'जोखिम नक्सा खोल्नुहोस्',
      staySafeBtn: 'सुरक्षा गाइड',
      kpiRainTitle: 'आजको वर्षा',
      kpiRainSub: 'निगरानी केन्द्रहरूको औसत',
      kpiRiskNearTitle: 'तपाईं नजिकको पहिरो जोखिम',
      kpiRiskNearSub: 'उपलब्ध मौसम जानकारीमा आधारित',
      kpiAttentionTitle: 'ध्यान दिनुपर्ने क्षेत्रहरू',
      kpiAttentionSub: 'मध्यम, उच्च वा अति उच्च जोखिम क्षेत्र',
      kpiWarningsTitle: 'नयाँ प्रमाणित चेतावनीहरू',
      kpiWarningsSub: 'सक्रिय सूचना (डेमो अलग)',
      dataUnavailable: 'डेटा उपलब्ध छैन',
      areasTitle: 'ध्यान दिनुपर्ने क्षेत्रहरू',
      areasSub: 'विवरण र कम्प्युटर-आधारित अनुमान हेर्न कुनै पनि ठाउँमा थिच्नुहोस्।',
      latestWarningsTitle: 'नयाँ प्रमाणित चेतावनीहरू',
      noLiveWarnings: 'अहिले कुनै सक्रिय चेतावनी छैन। भारी वर्षामा जिल्ला प्रशासनको सूचना मान्नुहोस्।',
      rainfallTrendTitle: 'बितेका १४ दिनको वर्षा',
      rainfallTrendSub: 'दैनिक वर्षा (मिमी) र ६५ मिमी सावधानी रेखा',
      recentReportsTitle: 'नयाँ सामुदायिक रिपोर्टहरू',
      noReportsYet: 'अहिलेसम्म कुनै रिपोर्ट आएको छैन। चिरा, ढुङ्गा खसेको वा बाटो बन्द देखेमा रिपोर्ट गर्नुहोस्।',
      checkRiskLink: 'विवरण हेर्नुहोस्',
      colArea: 'क्षेत्र',
      colRisk: 'जोखिम स्तर',
      colRainToday: 'आजको वर्षा',
      colUpdated: 'पछिल्लो अपडेट',
    },
    map: {
      title: 'सरल पहिरो जोखिम नक्सा',
      subtitle: 'राज्य र जिल्ला छान्नुहोस्, “मेरो स्थान खोज्नुहोस्” थिच्नुहोस् वा नक्सामा ट्याप गर्नुहोस्।',
      findMyLocation: 'मेरो स्थान खोज्नुहोस्',
      findingLocation: 'स्थान खोज्दै…',
      nearestArea: 'सबैभन्दा नजिकको निगरानी क्षेत्र: {{name}} (~{{km}} किमी)',
      locationError: 'लोकेसन बन्द वा उपलब्ध छैन। कृपया माथिबाट राज्य र जिल्ला छान्नुहोस्।',
      howDangerous: 'यो ठाउँ कति खतरनाक छ?',
      moreLikelyNote: 'पहिरो जाने सम्भावना बढी भएका ठाउँहरू:',
      rainfallToday: 'आजको वर्षा',
      past3Days: 'बितेका ३ दिन',
      checkSatellite: 'उपग्रह तस्बिर हेर्नुहोस्',
      checkAreaRisk: 'यो ठाउँ कति खतरनाक छ?',
    },
    alerts: {
      whereLabel: 'जोखिम कहाँ छ?',
      whatLabel: 'के भइरहेको छ?',
      whyLabel: 'यो ठाउँ किन जोखिममा छ?',
      doLabel: 'मानिसहरूले के गर्नुपर्छ?',
      updatedLabel: 'पछिल्लो अपडेट',
      officialLabel: 'आधिकारिक सरकारी चेतावनी',
      modelLabel: 'कम्प्युटर-आधारित अनुमान',
      adminLabel: 'प्रशासक सूचना',
      demoLabel: 'डेमो उदाहरण (लाइभ होइन)',
      tabLive: 'सक्रिय चेतावनी',
      tabInbox: 'मेरा सन्देश',
      tabRules: 'नियम र डेटा स्थिति',
      tabDemo: 'डेमो उदाहरण',
    },
    staySafe: {
      title: 'पहिरोबाट सुरक्षित रहनुहोस्',
      subtitle: 'भारी वर्षाअघि, खतराको सङ्केत देखिँदा र पहिरोको समयमा अपनाउने सरल उपायहरू।',
      callEmergency: '112 मा फोन गर्नुहोस्',
      viewFullGuide: 'पूरा सुरक्षा गाइड',
      beforeTitle: 'भारी वर्षाअघि',
      beforeItems: [
        'घर र भिरालो वरिपरिका नाला सफा राख्नुहोस्।',
        'आपतकालीन नम्बर (112, 1070, 1077) फोनमा सेभ राख्नुहोस् र टर्च तयार राख्नुहोस्।',
        'जिल्ला कार्यालयले तोकेको सुरक्षित आश्रयस्थल पहिले नै जान्नुहोस्।',
      ],
      signsTitle: 'पहिरोका सम्भावित सङ्केतहरू',
      signsItems: [
        'सडक, पर्खाल वा जमिनमा नयाँ चिरा देखिनु।',
        'रुख वा बिजुलीको खम्बा एक्कासि ढल्किनु।',
        'पानी एक्कासि धमिलो हुनु वा नयाँ मूल फुट्नु।',
        'राति गडगडाहट वा ढुङ्गा खसेको आवाज आउनु।',
      ],
      duringTitle: 'पहिरोको समयमा',
      duringItems: [
        'पहिरो बग्ने बाटोबाट टाढा अग्लो र सुरक्षित ठाउँमा जानुहोस्।',
        'रातिको भारी वर्षामा विशेष सतर्क रहनुहोस्।',
        'भिरालो बाटो र ढुङ्गा झर्ने ठाउँबाट नहिँड्नुहोस्।',
      ],
      helpTitle: 'आपतकालीन मद्दत कहाँ पाइन्छ',
      helpItems: [
        'प्रहरी, दमकल वा एम्बुलेन्सका लागि 112 डायल गर्नुहोस् (24×7)।',
        'विपद् नियन्त्रण कक्षका लागि 1070 वा 1077 मा फोन गर्नुहोस्।',
        'स्थानीय SDMA र प्रहरीको निर्देशन पालना गर्नुहोस्।',
      ],
    },
    report: {
      buttonLabel: 'पहिरोको रिपोर्ट गर्नुहोस्',
      simpleSubtitle: 'चिरा, ढुङ्गा खसेको वा बाटो बन्द देखेमा फोटो र स्थान पठाउनुहोस्।',
    },
  },
  brx: {
    ...EN_PLAIN,
    nav: {
      ...EN_PLAIN.nav,
      dashboard: 'गुदि बिलाइ',
      prediction: 'खोम थांनाय नाय',
      map: 'खोम नक्सा',
      satellite: 'सेटेलाइट सावगारि',
      rainfall: 'अखा',
      history: 'सिगांनि हा खुरनाय',
      alerts: 'सावथुन',
      vulnerability: 'खाथिनि जायगा',
      community: 'हा खुरनाय रिपोर्ट हर',
      research: 'बिजिरनाय आरो टेक्निकेल',
      emergency: 'रैखा जानाय आरो मदद',
    },
    riskGuide: {
      title: 'खोम गाबफोरनि ओंथि',
      lowDesc: 'दा गोबां सान्नांगौ गैया।',
      moderateDesc: 'सावथुन था।',
      highDesc: 'सावधान था आरो खोम गोनां दोंनायनिफ्राय गोजान था।',
      veryHighDesc: 'सरकारि सावथुन मानि आरो बिथोन मोनब्ला रैखा जायगायाव थां।',
      systemNote: 'बेफोर सिस्टेमनि खोम रोंगौसो, थार आन्दाज नङा।',
    },
    home: { ...EN_PLAIN.home, reportBtn: 'हा खुरनाय रिपोर्ट हर', dataUnavailable: 'डेटा मोनजायाखै' },
    staySafe: { ...EN_PLAIN.staySafe, callEmergency: '112 आव फोन खालाम' },
    report: { ...EN_PLAIN.report, buttonLabel: 'हा खुरनाय रिपोर्ट हर' },
  },
  mni: {
    ...EN_PLAIN,
    nav: {
      ...EN_PLAIN.nav,
      dashboard: 'হোম',
      prediction: 'খুদোংথিবা য়েংউ',
      map: 'খুদোংথিবা মেপ',
      satellite: 'সেতেলাইত মমি',
      rainfall: 'নোং চুবা',
      history: 'মমাংগী লৈপাক য়াকাইবা',
      alerts: 'চৌরাপ্পা',
      vulnerability: 'নক্না লৈবা মফমশিং',
      community: 'লৈপাক য়াকাইবগী রিপোর্ত তৌউ',
      research: 'থিগৎপা অমসুং তেক্নিকেল',
      emergency: 'ঙাকথোকপা অমসুং মতেং',
    },
    riskGuide: {
      title: 'খুদোংথিবগী মচুশিংগী অর্থ',
      lowDesc: 'হৌজিক্কী ওইনা য়াম্না চিংনফম ওইদে।',
      moderateDesc: 'চেকশিন্না লৈয়ু।',
      highDesc: 'চেকশিল্লু অমসুং খুদোংথিবা লম্বী-চীংদগী লাপ্পা লৈয়ু।',
      veryHighDesc: 'সরকারগী খঙহল্লকপা ইনউ অমসুং থোক্নবা হায়রবদি অশোই-অঙাম লৈতবা মফমদা চৎউ।',
      systemNote: 'মসি সিস্তেমগী খুদোংথিবগী থাকশিংনি, শোইদনা থোক্কনি হায়বদি নত্তে।',
    },
    home: { ...EN_PLAIN.home, reportBtn: 'লৈপাক য়াকাইবগী রিপোর্ত তৌউ', dataUnavailable: 'দেতা ফংদে' },
    staySafe: { ...EN_PLAIN.staySafe, callEmergency: '112 দা কোল তৌউ' },
    report: { ...EN_PLAIN.report, buttonLabel: 'লৈপাক য়াকাইবগী রিপোর্ত তৌউ' },
  },
  kha: {
    ...EN_PLAIN,
    nav: {
      ...EN_PLAIN.nav,
      dashboard: 'Sdong',
      prediction: 'Peit Ka Jingma',
      map: 'Map Jingma',
      satellite: 'Ki Dur Satellite',
      rainfall: 'Slap',
      history: 'Jingtwah Khyndew Barim',
      alerts: 'Jingmaham',
      vulnerability: 'Ki Jaka Hajan',
      community: 'Report Jingtwah Khyndew',
      research: 'Jingwad & Technical',
      emergency: 'Da Ia Lade & Jingiarap',
    },
    riskGuide: {
      title: 'Ka Jingmut Ki Rong Jingma',
      lowDesc: 'Ha kane ka por ka jingsngewkhuslai ka duna.',
      moderateDesc: 'To husiar.',
      highDesc: 'To husiar bad kiar na ki riat ba ma.',
      veryHighDesc: 'Bud ia ki jingmaham sorkar bad leit sha ka jaka ba shngain lada bthah.',
      systemNote: 'Kine ki dei ki kyrdan jingma jong ka system, ym ka jingkhein ba tikna.',
    },
    home: { ...EN_PLAIN.home, reportBtn: 'Report Jingtwah Khyndew', dataUnavailable: 'Ym don data' },
    map: { ...EN_PLAIN.map, findMyLocation: 'Shem Ia Nga' },
    staySafe: { ...EN_PLAIN.staySafe, callEmergency: 'Phone 112' },
    report: { ...EN_PLAIN.report, buttonLabel: 'Report Jingtwah Khyndew' },
  },
  grt: {
    ...EN_PLAIN,
    nav: {
      ...EN_PLAIN.nav,
      dashboard: 'Nok',
      prediction: 'Kengjoko Ni·atbo',
      map: 'Kengjoko Map',
      satellite: 'Satellite Chobi',
      rainfall: 'Mikka',
      history: 'A·a Be·ani Itihas',
      alerts: 'Sotorkoba',
      vulnerability: 'Sepangni Biaprang',
      community: 'A·a Be·ani Report On·bo',
      research: 'Am·sandiani aro Technical',
      emergency: 'Chel·chakani aro Dakchakani',
    },
    riskGuide: {
      title: 'Rongrangni Aganani',
      lowDesc: 'Da·alo biap chel·a dongkuenga.',
      moderateDesc: 'Sotorko dongbo.',
      highDesc: 'Simsakbo aro kengjoko biaponi chel·bo.',
      veryHighDesc: 'Sorkarini agananiko manibo aro nango ong·ode naljok biapona re·bo.',
      systemNote: 'Ia systemni kengjoko dakgrikani ong·a, chong·mot aganmanani ong·ja.',
    },
    home: { ...EN_PLAIN.home, reportBtn: 'A·a Be·ani Report On·bo', dataUnavailable: 'Data man·jaenga' },
    map: { ...EN_PLAIN.map, findMyLocation: 'Angni Biapko Sandibo' },
    staySafe: { ...EN_PLAIN.staySafe, callEmergency: '112 ona Call Ka·bo' },
    report: { ...EN_PLAIN.report, buttonLabel: 'A·a Be·ani Report On·bo' },
  },
  lus: {
    ...EN_PLAIN,
    nav: {
      ...EN_PLAIN.nav,
      dashboard: 'In',
      prediction: 'Hlauhawm Enfiah',
      map: 'Hlauhawm Map',
      satellite: 'Satellite Thlalak',
      rainfall: 'Ruah Sur',
      history: 'Leimin Hlui',
      alerts: 'Vaukhan',
      vulnerability: 'Hmun Hnai',
      community: 'Leimin Report Rawh',
      research: 'Zirchianna & Technical',
      emergency: 'Himna & Tanpuina',
    },
    riskGuide: {
      title: 'Hlauhawm Rawng Awmzia',
      lowDesc: 'Tun dinhmunah chuan a la hlauhawm lo.',
      moderateDesc: 'Fimkhur rawh.',
      highDesc: 'Fimkhur la, hmun awih hlauhawm pumpelh rawh.',
      veryHighDesc: 'Sorkar vaukhan zawm la, hmun himah insawn rawh.',
      systemNote: 'Hengte hi system hlauhawm tehna a ni a, thil thleng ngei tur sawina a ni lo.',
    },
    home: { ...EN_PLAIN.home, reportBtn: 'Leimin Report Rawh', dataUnavailable: 'Data a awm rih lo' },
    map: { ...EN_PLAIN.map, findMyLocation: 'Ka Awmna Zawng Rawh' },
    staySafe: { ...EN_PLAIN.staySafe, callEmergency: '112 Call Rawh' },
    report: { ...EN_PLAIN.report, buttonLabel: 'Leimin Report Rawh' },
  },
  nag: {
    ...EN_PLAIN,
    nav: {
      ...EN_PLAIN.nav,
      dashboard: 'Home',
      prediction: 'Khatra Check',
      map: 'Khatra Map',
      satellite: 'Satellite Photo',
      rainfall: 'Barish',
      history: 'Pura Landslide',
      alerts: 'Warning',
      vulnerability: 'Samne Jaga',
      community: 'Landslide Report Koribi',
      research: 'Research & Tech',
      emergency: 'Bachabole & Madad',
    },
    riskGuide: {
      title: 'Rang Laga Matlab',
      lowDesc: 'Etya besi chinta nai.',
      moderateDesc: 'Hoshiar thakibi.',
      highDesc: 'Dhyan rakhbi aru khatra slope para dur thakibi.',
      veryHighDesc: 'Sorkar warning manibi aru koyle safe jaga te jabi.',
      systemNote: 'Itu system laga risk category ase, pakka bhavishyavani nohoy.',
    },
    home: { ...EN_PLAIN.home, reportBtn: 'Landslide Report Koribi', dataUnavailable: 'Data nai' },
    map: { ...EN_PLAIN.map, findMyLocation: 'Moi Kote Ase Bisaribi' },
    staySafe: { ...EN_PLAIN.staySafe, callEmergency: '112 Call Koribi' },
    report: { ...EN_PLAIN.report, buttonLabel: 'Landslide Report Koribi' },
  },
  ao: {
    ...EN_PLAIN,
    nav: {
      ...EN_PLAIN.nav,
      dashboard: 'Home',
      prediction: 'Tetsüba Reprangtsü',
      map: 'Tetsüba Map',
      satellite: 'Satellite Noksa',
      rainfall: 'Tzünglu',
      history: 'Ali Tentsü Otsü',
      alerts: 'Osang',
      vulnerability: 'Tesem',
      community: 'Landslide Report Yoktsü',
      research: 'Research & Tech',
      emergency: 'Kumzüktsü & Yaritep',
    },
    riskGuide: {
      title: 'Tetsüba Rang Metettsü',
      lowDesc: 'Tang tetsüba ajema lir.',
      moderateDesc: 'Tashitak reprangtsü.',
      highDesc: 'Tashitak bilemdangang aser tetsüba tesem nungi pilar lir.',
      veryHighDesc: 'Sorkari osang mangang aser safe tesem nung aotsü.',
      systemNote: 'Iba system risk category aser teinyaktsü mesü.',
    },
    home: { ...EN_PLAIN.home, reportBtn: 'Landslide Report Yoktsü', dataUnavailable: 'Data malok' },
    staySafe: { ...EN_PLAIN.staySafe, callEmergency: '112 Call Ang' },
    report: { ...EN_PLAIN.report, buttonLabel: 'Landslide Report Yoktsü' },
  },
  ang: {
    ...EN_PLAIN,
    nav: {
      ...EN_PLAIN.nav,
      dashboard: 'Home',
      prediction: 'Mho Khrietha',
      map: 'Mho Map',
      satellite: 'Satellite Photo',
      rainfall: 'Terhü',
      history: 'Kechü Mho',
      alerts: 'Ketho',
      vulnerability: 'Keki Jaga',
      community: 'Landslide Report Puo',
      research: 'Research & Tech',
      emergency: 'Khruo Kekuo & Kechü',
    },
    riskGuide: {
      title: 'Mho Rang Kechü',
      lowDesc: 'Thie-u mho kechi tho.',
      moderateDesc: 'Hoshiar tho.',
      highDesc: 'Chazou tho, mho kevi-ko kiu kiu-u pfü.',
      veryHighDesc: 'Sorkari ketho rütho, safe jaga nu tse.',
      systemNote: 'Hau system risk category tho, pakka prediction mo.',
    },
    home: { ...EN_PLAIN.home, reportBtn: 'Landslide Report Puo', dataUnavailable: 'Data mo' },
    staySafe: { ...EN_PLAIN.staySafe, callEmergency: '112 Call Tho' },
    report: { ...EN_PLAIN.report, buttonLabel: 'Landslide Report Puo' },
  },
};
