/* =====================================================================
   DATOS DE LA BITÁCORA  ·  AQUÍ EDITAS TODO EL CONTENIDO
   ---------------------------------------------------------------------
   - "descripcion": breve descripción de lo que trató la sesión
     (se muestra al abrir el expediente)
   - tipo: "conferencia" | "magistral" | "taller" | "demo" | "clausura" | "receso"
   - Para quitar un evento, borra su bloque { ... }. Para agregar, copia uno.
   ===================================================================== */

const CONGRESO = {
  titulo: "Bitácora · Congreso NEXT UTXJ 2026",
  subtitulo: "Tecnologías de la Información · 23 al 27 de noviembre",
  autor: { nombre: "Felix Alain Tesillos Torres", grupo: "4C DSM" },

  dias: [
    {
      id: "lunes", etiqueta: "Lunes", fecha: "23 nov", modalidad: "Conferencias virtuales",
      eventos: [
        { hora: "9:00 – 10:00", tipo: "conferencia", titulo: "De las Palabras a la Inteligencia Artificial: PLN en Español",
          ponente: "Dr. Víctor Giovanni Morales Trujillo", lugar: "Virtual",
          resumen: "Introducción al Procesamiento del Lenguaje Natural y cómo las máquinas aprenden a interpretar el español.",
          puntos: ["Del texto plano a los modelos de lenguaje", "Retos propios del español: variantes y contexto", "Aplicaciones: traducción, asistentes y análisis de texto"],
          tags: ["PLN", "IA", "Lenguaje"], descripcion: "La conferencia explicó cómo la inteligencia artificial pasa de leer simples palabras a comprender el lenguaje humano, con énfasis en el español. Se habló de los retos que presentan sus variantes y regionalismos, y del uso del PLN en traductores, asistentes virtuales y análisis de textos." },
        { hora: "10:00 – 11:00", tipo: "conferencia", titulo: "Innovación digital con IA responsable e inclusiva",
          ponente: "Dra. Yenny Villuendas-Rey", lugar: "Virtual",
          resumen: "Sesgos algorítmicos, transparencia y representación equitativa al diseñar sistemas de IA.",
          puntos: ["Cómo nacen los sesgos en los datos y modelos", "La transparencia como requisito de confianza", "Diseñar tecnología que represente a todas las personas"],
          tags: ["Ética", "Sesgos", "Inclusión"], descripcion: "Se abordó la importancia de desarrollar inteligencia artificial de forma ética, evitando sesgos que discriminen a ciertos grupos de personas. La ponente destacó que la innovación digital debe ser transparente e incluir a todos desde el diseño." },
        { hora: "11:00 – 12:00", tipo: "conferencia", titulo: "No se acabó el futuro: cómo trabajar con IA, LLMs y agentes sin quedarte atrás",
          ponente: "Mtra. Erika Vilches González", lugar: "Virtual",
          resumen: "Estrategias para integrar IA generativa y agentes en el trabajo diario y mantenerse vigente profesionalmente.",
          puntos: ["Qué son los LLMs y los agentes", "Habilidades que siguen siendo humanas", "Cómo empezar a usar IA como herramienta de trabajo"],
          tags: ["LLMs", "Agentes", "Carrera"], descripcion: "La plática mostró que la IA no viene a sustituirnos, sino a cambiar la forma de trabajar. Se explicó qué son los LLMs y los agentes inteligentes, y cómo aprender a usarlos para seguir siendo competitivos en el campo laboral." },
        { hora: "12:00 – 1:00", tipo: "receso", titulo: "Receso" },
        { hora: "1:00 – 2:00", tipo: "conferencia", titulo: "Hackeando Mentes: la ingeniería social y su impacto en México",
          ponente: "MGTI. Ricardo Luis Ignacio Sánchez", lugar: "Virtual",
          resumen: "El factor humano como el eslabón más atacado en ciberseguridad y cómo se manifiesta en el contexto mexicano.",
          puntos: ["Técnicas comunes: phishing, pretexting, vishing", "Por qué funciona: urgencia, autoridad y confianza", "Hábitos para reducir el riesgo"],
          tags: ["Ciberseguridad", "Ingeniería social"], descripcion: "Trató sobre la ingeniería social, es decir, el engaño a las personas para obtener información o accesos. Se presentaron fraudes comunes en México, como llamadas y mensajes falsos, y la forma de identificarlos y prevenirlos." },
        { hora: "2:00 – 3:00", tipo: "conferencia", titulo: "Ask Me Anything: pregunta lo que quieras a un Ex-Googler y emprendedor en IA Responsable",
          ponente: "Dr. Héctor Pérez-Urbina · Tlanextli Group", lugar: "Virtual",
          resumen: "Sesión abierta de preguntas sobre carrera en grandes tecnológicas, emprendimiento e IA responsable.",
          puntos: ["Experiencia en la industria tecnológica", "Emprender en IA con enfoque responsable", "Consejos para estudiantes de TI"],
          tags: ["Emprendimiento", "IA responsable"], descripcion: "Fue una sesión de preguntas y respuestas con un ex trabajador de Google que ahora emprende en IA responsable. Compartió su experiencia en la industria tecnológica, cómo inició su empresa y recomendaciones para los estudiantes que quieren dedicarse a la tecnología." },
        { hora: "3:00 – 4:00", tipo: "conferencia", titulo: "IA en entornos de desarrollo reales",
          ponente: "Ing. Irving Jahir Ramirez Flores", lugar: "Virtual",
          resumen: "Cómo se usa la IA en el flujo diario de un equipo de desarrollo, más allá de la demo.",
          puntos: ["Asistentes de código en proyectos reales", "Límites, errores y revisión humana", "Buenas prácticas de adopción"],
          tags: ["Desarrollo", "Copilotos", "Software"], descripcion: "Se explicó cómo los equipos de desarrollo usan herramientas de IA en su trabajo diario, como asistentes que generan o revisan código. También se remarcó que estas herramientas cometen errores, por lo que siempre es necesaria la revisión del programador." },
        { hora: "4:00 – 5:00", tipo: "conferencia", titulo: "Multimodal Architecture for Mobile Robot Navigation",
          ponente: "Mtro. Alexander Agudelo Cardenas", lugar: "Virtual",
          resumen: "Arquitectura que combina comandos en lenguaje natural con aprendizaje por demostración para navegar robots móviles.",
          puntos: ["Comandos de voz/texto como entrada", "Aprendizaje por demostración (LfD)", "Integración de percepción y planeación"],
          tags: ["Robótica", "Multimodal", "LfD"], descripcion: "La conferencia presentó una arquitectura que permite a un robot móvil desplazarse combinando varias fuentes de información, como instrucciones en lenguaje natural y ejemplos que le enseña una persona. Se mostró cómo el robot integra lo que percibe para planear su recorrido." },
        { hora: "5:00 – 6:00", tipo: "conferencia", titulo: "Análisis de datos para la toma de decisiones estratégicas",
          ponente: "Dra. Lesly Katherin Herrera Riveros", lugar: "Virtual",
          resumen: "Cómo convertir datos en decisiones: del análisis descriptivo a la estrategia organizacional.",
          puntos: ["Preguntas de negocio antes que herramientas", "Indicadores y visualización", "Decisiones basadas en evidencia"],
          tags: ["Datos", "Estrategia", "Analítica"], descripcion: "Trató sobre cómo las organizaciones utilizan los datos para tomar mejores decisiones. Se explicó el proceso de recolectar, analizar y visualizar la información para convertirla en indicadores que guíen la estrategia de una empresa." }
      ]
    },
    {
      id: "martes", etiqueta: "Martes", fecha: "24 nov", modalidad: "Taller presencial",
      eventos: [
        { hora: "9:00 – 12:00", tipo: "taller", titulo: "Máster class de robótica con IA",
          ponente: "Dr. Omar Arturo Dominguez Ramírez", lugar: "Presencial · Lab 3",
          resumen: "Taller práctico donde la inteligencia artificial se aplica al control y comportamiento de sistemas robóticos.",
          puntos: ["Fundamentos de robótica y sensores", "IA aplicada a decisión y control", "Práctica guiada en laboratorio"],
          tags: ["Robótica", "IA", "Práctica"], descripcion: "Fue un taller práctico en el laboratorio donde se trabajó con robots y se aplicó inteligencia artificial para controlar su comportamiento. Se revisaron sensores, actuadores y la forma en que un robot toma decisiones a partir de lo que detecta." }
      ]
    },
    {
      id: "miercoles", etiqueta: "Miércoles", fecha: "25 nov", modalidad: "Centro Cultural Xicotepec",
      eventos: [
        { hora: "9:00 – 9:50", tipo: "conferencia", titulo: "Análisis de la marcha humana basado en IA y ambientes virtuales",
          ponente: "Dr. Juan Carlos González Islas", lugar: "Centro Cultural Xicotepec",
          resumen: "Uso de IA y entornos virtuales para estudiar y evaluar la forma de caminar de las personas.",
          puntos: ["Captura y análisis de movimiento", "Aplicaciones clínicas y de rehabilitación", "Realidad virtual como apoyo"],
          tags: ["Salud", "Movimiento", "VR"], descripcion: "La conferencia explicó cómo la inteligencia artificial y los ambientes virtuales ayudan a analizar la forma en que caminan las personas. Esto sirve para detectar problemas de movilidad y apoyar tratamientos de rehabilitación." },
        { hora: "9:50 – 10:40", tipo: "conferencia", titulo: "Estado actual de la Inteligencia Artificial",
          ponente: "Dr. Felix Agustín Castro Espinoza", lugar: "Centro Cultural Xicotepec",
          resumen: "Panorama de hasta dónde ha llegado la IA, sus áreas principales y hacia dónde se dirige.",
          puntos: ["Ramas de la IA y su madurez", "Logros y limitaciones actuales", "Tendencias a corto plazo"],
          tags: ["IA", "Panorama"], descripcion: "Se dio un panorama general de cómo se encuentra hoy la inteligencia artificial: sus principales ramas, los avances más importantes y las limitaciones que todavía tiene. También se comentaron las tendencias que se esperan en los próximos años." },
        { hora: "10:40 – 11:30", tipo: "conferencia", titulo: "Conectar, proteger y evolucionar: seguridad informática en la era de la IA",
          ponente: "Ing. Sergio Cruz Molina", lugar: "Centro Cultural Xicotepec",
          resumen: "Cómo cambia la ciberseguridad cuando la IA entra tanto a la defensa como al ataque.",
          puntos: ["Nuevas amenazas potenciadas por IA", "IA como herramienta de defensa", "Cultura de seguridad en las organizaciones"],
          tags: ["Seguridad", "IA", "Redes"], descripcion: "Trató sobre cómo proteger redes y sistemas en un momento en que la IA también es usada por los atacantes. Se habló de nuevas amenazas, de la IA como herramienta de defensa y de la importancia de una cultura de seguridad." },
        { hora: "11:30 – 12:00", tipo: "receso", titulo: "Receso" },
        { hora: "12:00 – 12:50", tipo: "conferencia", titulo: "Machine Learning: aplicaciones en la salud",
          ponente: "Dra. Abril Valeria Uriarte Arcia", lugar: "Centro Cultural Xicotepec",
          resumen: "Casos donde el aprendizaje automático apoya la prevención, detección y seguimiento en el ámbito médico.",
          puntos: ["Modelos para apoyo clínico", "Calidad y privacidad de los datos de salud", "De la investigación a la práctica"],
          tags: ["Machine Learning", "Salud"], descripcion: "Se presentaron aplicaciones del aprendizaje automático en el área médica, como modelos que ayudan a detectar enfermedades a tiempo. También se mencionó la importancia de cuidar la calidad y la privacidad de los datos de los pacientes." },
        { hora: "12:50 – 1:40", tipo: "conferencia", titulo: "La transición hacia el diagnóstico médico aumentado por IA",
          ponente: "Dr. Antonio Alarcón Paredes", lugar: "Centro Cultural Xicotepec",
          resumen: "El paso de herramientas de apoyo a un diagnóstico donde el médico y la IA trabajan en conjunto.",
          puntos: ["Qué significa «aumentado» y no «automatizado»", "Beneficios y riesgos", "Rol del profesional de la salud"],
          tags: ["Diagnóstico", "IA", "Medicina"], descripcion: "La conferencia habló de cómo la medicina avanza hacia un diagnóstico apoyado por inteligencia artificial, donde la IA no reemplaza al médico, sino que le da más información para decidir. Se comentaron sus beneficios y los riesgos de confiar ciegamente en ella." }
      ]
    },
    {
      id: "jueves", etiqueta: "Jueves", fecha: "26 nov", modalidad: "Cancha techada",
      eventos: [
        { hora: "9:00", tipo: "magistral", titulo: "Construyendo tu ventaja desde cero",
          ponente: "Adolfo Lazzari", lugar: "Conferencia magistral · Cancha techada",
          resumen: "Charla sobre cómo construir una ventaja competitiva personal y profesional partiendo desde el inicio.",
          puntos: ["Mentalidad y constancia", "Aprovechar oportunidades en tecnología", "Primeros pasos para diferenciarte"],
          tags: ["Desarrollo personal", "Carrera"], descripcion: "Fue una conferencia motivacional sobre cómo crear una ventaja propia aunque se empiece sin recursos ni experiencia. El ponente habló de disciplina, constancia y de aprovechar las oportunidades que ofrece la tecnología." }
      ]
    },
    {
      id: "viernes", etiqueta: "Viernes", fecha: "27 nov", modalidad: "Cancha techada",
      eventos: [
        { hora: "9:00", tipo: "demo", titulo: "6ª Demostración de Proyectos Integradores 2026",
          ponente: "Área de Tecnologías de la Información", lugar: "Cancha techada",
          resumen: "Exhibición de los proyectos integradores desarrollados por estudiantes del área de TI.",
          puntos: ["Proyectos con aplicación real", "Trabajo en equipo e integración de materias", "Retroalimentación del público"],
          tags: ["Proyectos", "Demostración"], descripcion: "Se exhibieron los proyectos integradores que realizaron los estudiantes del área de Tecnologías de la Información. Cada equipo presentó su propuesta, explicó su funcionamiento y recibió comentarios de los asistentes." },
        { hora: "10:30 – 11:00", tipo: "magistral", titulo: "Conferencia magistral (título por confirmar)",
          ponente: "Atleta Duilio Jared Carrillo González", lugar: "Cancha techada",
          resumen: "Experiencia de un atleta sobre disciplina, metas y superación. Completa el título según el programa final.",
          puntos: ["Disciplina y constancia", "Metas y resiliencia", "Lecciones aplicables a la vida profesional"],
          tags: ["Motivación", "Disciplina"], descripcion: "El atleta compartió su experiencia deportiva y cómo la disciplina y la constancia lo ayudaron a alcanzar sus metas. Relacionó esos valores con la vida académica y profesional." },
        { hora: "11:00 – 11:30", tipo: "magistral", titulo: "¿IA-tú sabes?",
          ponente: "L.S.C.A. Raúl Eduardo Gonzalez Argote", lugar: "Cancha techada",
          resumen: "Acercamiento a la inteligencia artificial: qué es, qué puede hacer y qué conviene saber antes de usarla.",
          puntos: ["Conceptos básicos de IA", "Usos cotidianos y profesionales", "Pensamiento crítico frente a la IA"],
          tags: ["IA", "Divulgación"], descripcion: "Con un juego de palabras en el título, la conferencia invitó a reflexionar sobre qué tanto sabemos realmente de la inteligencia artificial. Se explicaron conceptos básicos, sus usos cotidianos y la importancia de usarla con pensamiento crítico." },
        { hora: "11:30 – 12:00", tipo: "magistral", titulo: "Copilotos en el aula: código, algoritmos y el futuro de la educación con IA",
          ponente: "Por confirmar (revisa el programa)", lugar: "Cancha techada",
          resumen: "Cómo los copilotos de IA cambian la forma de aprender y enseñar programación y algoritmos.",
          puntos: ["Asistentes de código para aprender", "Riesgos: dependencia y plagio", "Nuevo rol del docente y del estudiante"],
          tags: ["Educación", "Copilotos", "Código"], descripcion: "Trató sobre cómo los asistentes de IA para programar están cambiando la manera de aprender y enseñar código y algoritmos. Se habló de sus ventajas para el estudiante y del riesgo de depender de ellos sin entender lo que hacen." },
        { hora: "12:00 – 12:30", tipo: "receso", titulo: "Receso" },
        { hora: "12:45 – 1:30", tipo: "magistral", titulo: "¿De qué escuela vienes?",
          ponente: "I.T.I.C. Rodolfo J. Cuevas Cabrera", lugar: "Cancha techada",
          resumen: "Reflexión sobre la formación académica y cómo se refleja en el camino profesional.",
          puntos: ["Valor de la formación técnica", "De la escuela al entorno laboral", "Identidad profesional"],
          tags: ["Trayectoria", "Formación"], descripcion: "La plática habló de la importancia de la formación académica y de cómo la escuela de la que venimos influye en nuestro camino profesional. Se destacó el valor de la preparación técnica para entrar al mundo laboral." },
        { hora: "1:30 – 2:15", tipo: "magistral", titulo: "Del código al dato: construyendo la tecnología del futuro",
          ponente: "Ing. Uriel Arturo Leal Romero", lugar: "Cancha techada",
          resumen: "El recorrido que va de programar sistemas a aprovechar los datos como base de nuevas tecnologías.",
          puntos: ["Software y datos como un mismo ciclo", "Habilidades de ingeniería de datos", "Tecnologías emergentes"],
          tags: ["Datos", "Software"], descripcion: "Se explicó cómo la tecnología ha pasado de centrarse solo en programar sistemas a aprovechar los datos que esos sistemas generan. El ponente mostró cómo el software y los datos, juntos, son la base de las tecnologías del futuro." },
        { hora: "2:15 – 3:00", tipo: "magistral", titulo: "Más allá del producto: personas, procesos e innovación",
          ponente: "I.T.I.C. Edith Calva Pacheco", lugar: "Cancha techada",
          resumen: "Construir tecnología exitosa implica equipos, procesos claros y una cultura de innovación.",
          puntos: ["Personas en el centro del producto", "Procesos ágiles y mejora continua", "Innovar de forma sostenida"],
          tags: ["Producto", "Procesos", "Innovación"], descripcion: "La conferencia explicó que un buen producto tecnológico no depende solo del software, sino de las personas que lo construyen y de los procesos que siguen. Se habló de trabajo en equipo, metodologías y de cómo innovar de forma constante." },
        { hora: "3:00 – 3:45", tipo: "magistral", titulo: "Ecosistemas digitales",
          ponente: "M.B.A. Perla Salcedo Sánchez", lugar: "Cancha techada",
          resumen: "Cómo se conectan plataformas, empresas y usuarios en un ecosistema digital.",
          puntos: ["Plataformas e integración", "Modelos de negocio digitales", "Oportunidades para nuevos perfiles de TI"],
          tags: ["Ecosistemas", "Negocio digital"], descripcion: "Trató sobre los ecosistemas digitales, es decir, cómo plataformas, empresas y usuarios se conectan e interactúan en línea. Se mencionaron ejemplos de negocios digitales y las oportunidades que generan para los profesionales de TI." },
        { hora: "3:45", tipo: "clausura", titulo: "Clausura",
          ponente: "Ceremonia de cierre", lugar: "Cancha techada",
          resumen: "Cierre oficial del Congreso NEXT UTXJ 2026.",
          puntos: ["Conclusiones generales de la semana", "Reconocimientos", "Lo que me llevo del congreso"],
          tags: ["Cierre"], descripcion: "Fue el cierre oficial del Congreso NEXT UTXJ 2026, donde se compartieron las conclusiones de la semana y se entregaron reconocimientos a los participantes." }
      ]
    }
  ]
};
