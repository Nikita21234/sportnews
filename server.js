const express = require('express');
const axios = require('axios');
const cheerio = require('cheerio');
const cron = require('node-cron');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());

let newsCache = {
  football: [],
  hockey: [],
  f1: []
};

const RSS_FEEDS = {
  football: 'https://www.sports.ru/rss/football.xml',
  hockey: 'https://www.sports.ru/rss/hockey.xml',
  f1: 'https://www.sports.ru/rss/auto.xml'
};

async function fetchNewsFromRSS(category, url) {
  try {
    console.log('Loading ' + category + ': ' + url);
    const response = await axios.get(url, { timeout: 10000 });
    const $ = cheerio.load(response.data, { xmlMode: true });
    const items = [];

    $('item').each((i, el) => {
      if (i >= 10) return false;
      const title = $(el).find('title').text().trim();
      let description = $(el).find('description').text().trim();
      if (!description) {
        description = $(el).find('encoded').text().trim();
      }
      let cleanDesc = description.replace(/<[^>]*>/g, '').trim();
      if (cleanDesc.length > 300) {
        cleanDesc = cleanDesc.substring(0, 300) + '...';
      }
      let pubDate = $(el).find('pubDate').text().trim();
      if (!pubDate) {
        pubDate = $(el).find('date').text().trim();
      }
      if (title || cleanDesc) {
        items.push({
          id: category + '-' + i,
          title: title || 'No title',
          fullText: cleanDesc || title || 'No description',
          time: pubDate ? new Date(pubDate).toLocaleString('ru-RU', { timeZone: 'Europe/Moscow' }) : 'recently',
          sport: category
        });
      }
    });

    console.log(category + ': ' + items.length + ' news');
    return items.length > 0 ? items : null;
  } catch (err) {
    console.error('Error ' + category + ': ' + err.message);
    return null;
  }
}

async function updateCategory(category) {
  const news = await fetchNewsFromRSS(category, RSS_FEEDS[category]);
  if (news) {
    newsCache[category] = news;
  } else {
    console.log('No data for ' + category);
  }
}

async function updateAllNews() {
  console.log('=== Updating ===');
  await updateCategory('football');
  await updateCategory('hockey');
  await updateCategory('f1');
  console.log('=== Done ===');
}

app.get('/api/news/:category', (req, res) => {
  const category = req.params.category;
  if (newsCache[category]) {
    res.json(newsCache[category]);
  } else {
    res.status(404).json({ error: 'Category not found' });
  }
});

updateAllNews();
cron.schedule('*/15 * * * *', updateAllNews);

app.listen(PORT, () => {
  console.log('Backend port ' + PORT);
});