require("dotenv").config();
const TOKEN = process.env.BOT_TOKEN;

if (!TOKEN) {
    throw new Error("BOT_TOKEN missing in .env");
}

const TELEGRAM_API = `https://api.telegram.org/bot${TOKEN}`;

async function sendMessage(chatId, text) {
    await fetch(`${TELEGRAM_API}/sendMessage`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
        },
        body: JSON.stringify({
            chat_id: chatId,
            text,
            parse_mode: "Markdown",
            disable_web_page_preview: false,
        }),
    });
}

function cleanUrl(url) {
    try {
        const parsed = new URL(url);
        // Remove Amazon /ref= tracking path
        parsed.pathname = parsed.pathname.replace(/\/ref=[^/?]+/g, "");
        // Remove unnecessary tracking params
        const blockedParams = [
            "tag",
            "ref",
            "affiliate",
            "clickid",
            "pid",
            "offer_id",
            "pwsvid",
            "src",
            "userClusterId",
            "segmentIds",
            "classifier",
            "customertype",
            "curated",
            "curatedid",
            "attribution_window",
            "return_cancellation_window"
        ];

        const keys = [...parsed.searchParams.keys()];
        for (const key of keys) {
            if (
                key.startsWith("utm_") ||
                blockedParams.includes(key)
            ) {
                parsed.searchParams.delete(key);
            }
        }
        return `${parsed.origin}${parsed.pathname}`;
    } catch {
        return url;
    }

}

async function expandUrl(shortUrl) {
    const controller = new AbortController();
    const timeout = setTimeout(() => {
        controller.abort();
    }, 10000);
    try {
        const response = await fetch(shortUrl, {
            redirect: "follow",
            signal: controller.signal,
            headers: {
                "User-Agent":
                    "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
            },
        });
        return cleanUrl(response.url);
    } catch (error) {
        console.error("Expand Error:", error.message);
        return null;
    } finally {
        clearTimeout(timeout);
    }
}



let offset = 0;

async function getUpdates() {
    try {
        const response = await fetch(
            `${TELEGRAM_API}/getUpdates?offset=${offset}`
        );
        const data = await response.json();
        // console.log(data);
        // Prevent crash if Telegram returns error
        if (!data.ok || !Array.isArray(data.result)) {
            console.error("Invalid Telegram Response");
            return;
        }
        for (const update of data.result) {
            offset = update.update_id + 1;
            const message = update.message;
            if (!message?.text) continue;
            const chatId = message.chat.id;
            const urls =
                message.text.match(/https?:\/\/[^\s]+/g);
            if (!urls) continue;
            for (const url of urls) {
                const finalUrl = await expandUrl(url);
                if (finalUrl) {
                    await sendMessage(
                        chatId,
                        `✅ Clean URL\n\n🔗 ${finalUrl}\n\n🧹 Tracking Removed`
                    );
                }
            }
        }
    } catch (error) {
        console.error("getUpdates Error:", error.message);
    }
}


async function startBot() {
    while (true) {
        await getUpdates();
        await new Promise((resolve) =>
            setTimeout(resolve, 3000)
        );
    }
}

console.log("Bot Running...");
startBot();