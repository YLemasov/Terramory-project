import { defineMessages } from "../define";

/** Moderation (reports) page. */
export const admin = defineMessages(
  {
    title: "Reported stories",
    statusNav: "Report status",
    statuses: { OPEN: "Open", ACTIONED: "Actioned", DISMISSED: "Dismissed" },
    empty: "Nothing here. 🎉",
    reportedBy: "reported by @{user} on {date}",
    storyHidden: "· story hidden",
    byAuthor: "by @{author}",
    actions: {
      restore: "Restore story",
      hide: "Hide story",
      dismiss: "Dismiss report",
      failed: "Failed",
    },
  },
  {
    lv: {
      title: "Stāsti, par kuriem ziņots",
      statusNav: "Ziņojuma statuss",
      statuses: { OPEN: "Atvērtie", ACTIONED: "Apstrādātie", DISMISSED: "Noraidītie" },
      empty: "Šeit nekā nav. 🎉",
      reportedBy: "ziņoja @{user}, {date}",
      storyHidden: "· stāsts paslēpts",
      byAuthor: "autors: @{author}",
      actions: {
        restore: "Atjaunot stāstu",
        hide: "Paslēpt stāstu",
        dismiss: "Noraidīt ziņojumu",
        failed: "Neizdevās",
      },
    },
    ru: {
      title: "Жалобы на истории",
      statusNav: "Статус жалобы",
      statuses: { OPEN: "Открытые", ACTIONED: "Меры приняты", DISMISSED: "Отклонённые" },
      empty: "Здесь пусто. 🎉",
      reportedBy: "жалоба от @{user}, {date}",
      storyHidden: "· история скрыта",
      byAuthor: "автор: @{author}",
      actions: {
        restore: "Вернуть историю",
        hide: "Скрыть историю",
        dismiss: "Отклонить жалобу",
        failed: "Не удалось",
      },
    },
  },
);
