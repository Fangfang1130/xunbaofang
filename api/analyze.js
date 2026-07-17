// 寻宝房 API - 八字选房分析
// netlify/functions/analyze.js

const { analyzeBazi, calcDirection, computeWx, matchScore10, analyzeTrend, fiveTag, fiveTip } = require('./core.js');

exports.handler = async function(event, context) {
  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ error: '请使用POST请求' })
    };
  }

  if (!event.body || event.body.trim() === '' || event.body === '{}') {
    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        success: false,
        message: '请提供完整的请求参数',
        bazi: null,
        houses: [],
        bestMatch: null
      })
    };
  }

  try {
    const params = JSON.parse(event.body);

    if (!params.birthDate) {
      return { statusCode: 400, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ error: '缺少必填参数：birthDate' }) };
    }

    let shi = Number(params.birthShi);
    if (isNaN(shi) && typeof params.birthShi === 'string') {
      const match = params.birthShi.match(/(\d+)/);
      if (match) shi = Number(match[1]);
    }
    if (isNaN(shi)) {
      return { statusCode: 400, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ error: '出生时辰格式错误：' + params.birthShi }) };
    }

    if (!params.gender) {
      return { statusCode: 400, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ error: '缺少必填参数：gender' }) };
    }

    const dateParts = params.birthDate.split('-');
    const y = Number(dateParts[0]), m = Number(dateParts[1]), d = Number(dateParts[2]);
    const bazi = analyzeBazi(y, m, d, shi, params.gender);

    let houses = params.houses;
    if (!houses || (Array.isArray(houses) && houses.length === 0)) {
      return { statusCode: 400, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ error: '缺少房源数据：houses' }) };
    }
    if (typeof houses === 'string') {
      houses = [{ name: houses.trim() }];
    }
    if (!Array.isArray(houses)) {
      return { statusCode: 400, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ error: 'houses格式错误' }) };
    }

    const results = houses.map(house => {
      const h = {
        name: house.name || '未命名小区',
        city: house.city || '',
        plate: house.plate || '其他',
        dir: house.dir || '',
        park: house.park || 0,
        parkDist: house.parkDist || 800,
        parkScale: house.parkScale || 4,
        shop: house.shop || 0,
        water: house.water || 1500,
        road: house.road || 1000,
        subway: house.subway || 1500,
        metroDist: house.metroDist || 1500,
        school: house.school || '暂无学区数据',
        hosp: house.hosp || '周边综合医院',
        fireType: house.fireType || 'mild',
        noiseLevel: house.noiseLevel || 0,
        hist: house.hist || null
      };

      if (!h.dir && house.lng && house.lat) {
        h.dir = calcDirection(house.lng, house.lat);
      }

      let wx;
      if (params.wx && params.answers) {
        wx = params.wx;
        if (params.answers) {
          applyAnswersToHouse(h, params.answers);
        }
      } else {
        wx = computeWx(h);
      }

      const floor = house.floor || '未填写';
      const match = matchScore10(bazi, wx, h, floor);
      const trendStr = analyzeTrend(house.hist || null);

      return {
        name: h.name,
        city: h.city,
        plate: h.plate,
        dir: h.dir,
        wx,
        matchScore: match.score,
	rawScore: match.raw,
        matchDetail: match.detail,
        xiList: match.xiList,
        jiList: match.jiList,
        trendStr,
        fiveTag: fiveTag(match.score),
        fiveTip: fiveTip(match.score)
      };
    });

    results.sort((a, b) => b.matchScore - a.matchScore);

    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        success: true,
        bazi: {
          dateStr: bazi.dateStr,
          gender: bazi.gender,
          four: bazi.four,
          imbalanceLevel: bazi.imbalanceLevel,
          xi: bazi.xi,
          ji: bazi.ji,
          bodyRoot: bazi.bodyRoot,
          bodyFeatures: bazi.bodyFeatures,
          emotions: bazi.emotions,
          healthAdvice: bazi.healthAdvice,
          needDesc: bazi.needDesc
        },
        houses: results,
        bestMatch: results[0]
      })
    };

  } catch (error) {
    return {
      statusCode: 500,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ error: '服务器错误: ' + error.message })
    };
  }
};

function applyAnswersToHouse(h, answers) {
  if (answers.q03 !== undefined) {
    if (answers.q03 === 0) h.water = 300;
    else if (answers.q03 === 1) h.water = 800;
    else if (answers.q03 === 2) h.water = 2000;
    else if (answers.q03 === 3) h.water = 100;
  }
  if (answers.q04 !== undefined) {
    if (answers.q04 === 0) { h.park = 2; h.parkDist = 300; h.parkScale = 5; }
    else if (answers.q04 === 1) { h.park = 1; h.parkDist = 600; h.parkScale = 3; }
    else if (answers.q04 === 2) { h.park = 0; h.parkDist = 1500; }
    else if (answers.q04 === 3) { h.park = 3; h.parkDist = 100; h.parkScale = 5; }
  }
  if (answers.q05 !== undefined) {
    if (answers.q05 === 0) h.shop = 4;
    else if (answers.q05 === 1) h.shop = 2;
    else if (answers.q05 === 2) h.shop = 0;
    else if (answers.q05 === 3) h.shop = 0;
  }
  if (answers.q08 !== undefined) {
    if (answers.q08 === 0) { h.road = 50; h.noiseLevel = 2; }
    else if (answers.q08 === 1) { h.road = 200; h.noiseLevel = 1; }
    else if (answers.q08 === 2) { h.road = 500; h.noiseLevel = 0; }
    else if (answers.q08 === 3) { h.road = 1000; h.noiseLevel = 0; }
  }
  if (answers.q09 !== undefined) {
    if (answers.q09 === 0) { h.subway = 300; h.metroDist = 300; }
    else if (answers.q09 === 1) { h.subway = 800; h.metroDist = 800; }
    else if (answers.q09 === 2) { h.subway = 2000; h.metroDist = 2000; }
  }
  if (answers.q10 !== undefined) {
    if (answers.q10 === 0) h.dir = '南';
    else if (answers.q10 === 1) h.dir = '东南';
    else if (answers.q10 === 2) h.dir = '东';
    else if (answers.q10 === 3) h.dir = '北';
  }
  if (answers.q12 !== undefined) {
    if (answers.q12 === 0) h.park = Math.max(h.park, 3);
    else if (answers.q12 === 1) h.park = Math.max(h.park, 1);
  }
  if (answers.q14 !== undefined) {
    if (answers.q14 === 0) h.fireType = 'mild';
    else if (answers.q14 === 3) h.fireType = 'fierce';
  }
}
