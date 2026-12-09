const username = process.argv[2]?.trim().toLowerCase();

if (process.argv.length !== 3 || !/^[a-z0-9][a-z0-9_.-]{2,31}$/.test(username ?? '')) {
  console.error('Укажите логин существующего аккаунта: node backend/assignLegacyTasks.js <логин>');
  process.exitCode = 1;
} else {
  const user = require('./db/authRepository').findUser(username);
  if (!user) {
    console.error('Аккаунт с таким логином не найден.');
    process.exitCode = 1;
  } else {
    const count = require('./db/tasksRepository').assignLegacyTasks(user.id);
    console.log(`Задач назначено аккаунту ${user.username}: ${count}`);
  }
}
