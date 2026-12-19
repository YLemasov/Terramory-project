import { defineMessages } from "../define";

/** Names of the fixed lists in src/lib/constants.ts, keyed by their ids. */
export const catalog = defineMessages(
  {
    categories: {
      FUNNY: "Funny moments",
      TRAVEL: "Travel",
      FRIENDSHIP: "Friendship",
      FAMILY: "Family",
      ROMANCE: "Romance",
      CHILDHOOD: "Childhood",
      ADVENTURE: "Adventure",
      SAD: "Sad memories",
      UNUSUAL: "Unusual events",
      OTHER: "Other",
    },
    reactions: {
      TOUCHING: "Touching",
      FUNNY: "Funny",
      AMAZING: "Amazing",
      SAD: "Sad",
      RELATABLE: "Been there",
    },
    reportReasons: {
      SPAM: "Spam or advertising",
      HARASSMENT: "Harassment or hate",
      PERSONAL_INFO: "Reveals someone's private information",
      INAPPROPRIATE: "Inappropriate or explicit content",
      OTHER: "Something else",
    },
    sorts: {
      newest: "Newest",
      popular: "Most loved",
      event_desc: "Event date ↓",
      event_asc: "Event date ↑",
    },
    visibility: {
      PRIVATE: "Private",
      PUBLIC: "Public",
    },
    precision: {
      EXACT: "Exact location",
      APPROXIMATE: "Approximate location",
    },
  },
  {
    lv: {
      categories: {
        FUNNY: "Smieklīgi mirkļi",
        TRAVEL: "Ceļojumi",
        FRIENDSHIP: "Draudzība",
        FAMILY: "Ģimene",
        ROMANCE: "Romantika",
        CHILDHOOD: "Bērnība",
        ADVENTURE: "Piedzīvojumi",
        SAD: "Skumjas atmiņas",
        UNUSUAL: "Neparasti notikumi",
        OTHER: "Cits",
      },
      reactions: {
        TOUCHING: "Aizkustinoši",
        FUNNY: "Smieklīgi",
        AMAZING: "Apbrīnojami",
        SAD: "Skumji",
        RELATABLE: "Pazīstami",
      },
      reportReasons: {
        SPAM: "Surogātpasts vai reklāma",
        HARASSMENT: "Aizskaršana vai naids",
        PERSONAL_INFO: "Atklāj kāda privātu informāciju",
        INAPPROPRIATE: "Nepiedienīgs vai atklāts saturs",
        OTHER: "Kas cits",
      },
      sorts: {
        newest: "Jaunākie",
        popular: "Populārākie",
        event_desc: "Notikuma datums ↓",
        event_asc: "Notikuma datums ↑",
      },
      visibility: {
        PRIVATE: "Privāts",
        PUBLIC: "Publisks",
      },
      precision: {
        EXACT: "Precīza atrašanās vieta",
        APPROXIMATE: "Aptuvena atrašanās vieta",
      },
    },
    ru: {
      categories: {
        FUNNY: "Смешные моменты",
        TRAVEL: "Путешествия",
        FRIENDSHIP: "Дружба",
        FAMILY: "Семья",
        ROMANCE: "Романтика",
        CHILDHOOD: "Детство",
        ADVENTURE: "Приключения",
        SAD: "Грустные воспоминания",
        UNUSUAL: "Необычные события",
        OTHER: "Другое",
      },
      reactions: {
        TOUCHING: "Трогательно",
        FUNNY: "Смешно",
        AMAZING: "Удивительно",
        SAD: "Грустно",
        RELATABLE: "Знакомо",
      },
      reportReasons: {
        SPAM: "Спам или реклама",
        HARASSMENT: "Оскорбления или ненависть",
        PERSONAL_INFO: "Раскрывает чужие личные данные",
        INAPPROPRIATE: "Неприемлемый или откровенный контент",
        OTHER: "Другое",
      },
      sorts: {
        newest: "Сначала новые",
        popular: "Самые любимые",
        event_desc: "Дата события ↓",
        event_asc: "Дата события ↑",
      },
      visibility: {
        PRIVATE: "Личное",
        PUBLIC: "Публичное",
      },
      precision: {
        EXACT: "Точное место",
        APPROXIMATE: "Примерное место",
      },
    },
  },
);
