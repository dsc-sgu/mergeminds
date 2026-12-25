import { randomInt } from "node:crypto";

const men = [
  ["Алексей", "alexey"],
  ["Артём", "artem"],
  ["Даниил", "daniil"],
  ["Дмитрий", "dmitry"],
  ["Егор", "egor"],
  ["Иван", "ivan"],
  ["Илья", "ilya"],
  ["Кирилл", "kirill"],
  ["Максим", "maxim"],
  ["Никита", "nikita"],
  ["Павел", "pavel"],
  ["Роман", "roman"],
  ["Сергей", "sergey"],
  ["Тимур", "timur"],
  ["Фёдор", "fedor"],
] as const;

const women = [
  ["Алина", "alina"],
  ["Анастасия", "anastasia"],
  ["Анна", "anna"],
  ["Валерия", "valeria"],
  ["Дарья", "daria"],
  ["Екатерина", "ekaterina"],
  ["Елизавета", "elizaveta"],
  ["Ирина", "irina"],
  ["Ксения", "ksenia"],
  ["Мария", "maria"],
  ["Наталья", "natalia"],
  ["Ольга", "olga"],
  ["Полина", "polina"],
  ["Софья", "sofia"],
  ["Юлия", "yulia"],
] as const;

const surnames = [
  ["Белов", "belov"],
  ["Волков", "volkov"],
  ["Громов", "gromov"],
  ["Зайцев", "zaitsev"],
  ["Козлов", "kozlov"],
  ["Кузнецов", "kuznetsov"],
  ["Макаров", "makarov"],
  ["Миронов", "mironov"],
  ["Морозов", "morozov"],
  ["Новиков", "novikov"],
  ["Орлов", "orlov"],
  ["Павлов", "pavlov"],
  ["Попов", "popov"],
  ["Романов", "romanov"],
  ["Смирнов", "smirnov"],
  ["Соколов", "sokolov"],
  ["Тихонов", "tikhonov"],
  ["Фролов", "frolov"],
  ["Чернов", "chernov"],
  ["Яковлев", "yakovlev"],
] as const;

const names = surnames.flatMap(([surname, latin]) => [
  ...men.map(([name, first]) => ({ fullName: `${name} ${surname}`, login: `${first}.${latin}` })),
  ...women.map(([name, first]) => ({
    fullName: `${name} ${surname}а`,
    login: `${first}.${latin}a`,
  })),
]);

export function studentProfiles(ids: bigint[]) {
  const available = [...names];

  return ids.map((id) => {
    const [student] = available.splice(randomInt(available.length), 1);

    return { id, fullName: student.fullName, email: `${student.login}${id}@example.test` };
  });
}
