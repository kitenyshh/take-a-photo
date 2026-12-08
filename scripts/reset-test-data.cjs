
const { PrismaClient } = require('@prisma/client');
const readline = require('node:readline/promises');
const { stdin, stdout } = require('node:process');

const prisma = new PrismaClient();

async function getCounts(db) {
    return {
        users: await db.user.count(),
        profiles: await db.profile.count(),
        sessions: await db.session.count(),
        bookings: await db.booking.count(),
        payments: await db.payment.count(),
        reviews: await db.review.count(),
        slots: await db.slot.count(),
        services: await db.service.count(),
        photos: await db.photo.count(),
        events: await db.event.count()
    };
}

async function main() {
    const databaseUrl = process.env.DATABASE_URL;

    if (!databaseUrl) {
        throw new Error('DATABASE_URL не найден');
    }

    const url = new URL(databaseUrl);

    const allowedHosts = [
        'localhost',
        '127.0.0.1',
        '[::1]'
    ];

    if (!allowedHosts.includes(url.hostname)) {
        throw new Error(
            'Очистка разрешена только для локальной базы данных'
        );
    }

    if (process.env.NODE_ENV === 'production') {
        throw new Error(
            'Очистка запрещена в production'
        );
    }

    console.log('\n=== TAKE A PHOTO! ===');
    console.log('Очистка тестовых данных\n');

    console.log('Сервер:', url.hostname);
    console.log('Порт:', url.port || '5432');
    console.log('База данных:', url.pathname.slice(1));

    const before = await getCounts(prisma);

    console.log('\nДанные до очистки:');
    console.table(before);

    console.log('\nБудут удалены:');
    console.log('- Бронирования и платежи');
    console.log('- Отзывы');
    console.log('- Слоты и услуги');
    console.log('- Фотографии');
    console.log('- События аналитики');

    console.log('\nПрофили будут сброшены до Free.');
    console.log('Аккаунты и сессии будут сохранены.');

    const rl = readline.createInterface({
        input: stdin,
        output: stdout
    });

    let answer;

    try {
        answer = await rl.question(
            '\nДля подтверждения введи RESET: '
        );
    } finally {
        rl.close();
    }

    if (answer.trim() !== 'RESET') {
        console.log('\nОчистка отменена.');
        return;
    }

    await prisma.$transaction(async (tx) => {
        await tx.review.deleteMany();
        await tx.payment.deleteMany();
        await tx.booking.deleteMany();
        await tx.slot.deleteMany();
        await tx.service.deleteMany();
        await tx.photo.deleteMany();
        await tx.event.deleteMany();

        await tx.profile.updateMany({
            data: {
                bio: '',
                style: 'Портрет',
                published: false,
                proUntil: null
            }
        });
    });

    const after = await getCounts(prisma);

    console.log('\nДанные после очистки:');
    console.table(after);

    console.log('\nОчистка успешно завершена!');
    console.log('Аккаунты пользователей сохранены.');
    console.log('База готова к новому тестированию.');
}

main()
    .catch((error) => {
        console.error('\nОшибка очистки:', error.message);
        process.exitCode = 1;
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
