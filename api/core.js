// 寻宝房 · 核心计算模块 v4.1
// netlify/functions/analyze/core.js
// 文档依据：MX-PF-20260621 八字五行命格测算+人宅匹配完整方法论

// ==================== 天干地支常量 ====================
const STEMS = ["甲","乙","丙","丁","戊","己","庚","辛","壬","癸"];
const BRANCHES = ["子","丑","寅","卯","辰","巳","午","未","申","酉","戌","亥"];
const SWX = ['木','木','火','火','土','土','金','金','水','水'];
const BWX = ['水','土','木','木','土','火','火','土','金','金','土','水'];
const HIDDEN_STEMS = {
  子:['癸'],丑:['己','癸','辛'],寅:['甲','丙','戊'],卯:['乙'],
  辰:['戊','乙','癸'],巳:['丙','戊','庚'],午:['丁','己'],未:['己','丁','乙'],
  申:['庚','壬','戊'],酉:['辛'],戌:['戊','辛','丁'],亥:['壬','甲']
};
const WX_RELATION = {
  木:{生:'火',克:'土',被生:'水',被克:'金'},
  火:{生:'土',克:'金',被生:'木',被克:'水'},
  土:{生:'金',克:'水',被生:'火',被克:'木'},
  金:{生:'水',克:'木',被生:'土',被克:'火'},
  水:{生:'木',克:'火',被生:'金',被克:'土'}
};
const FLOOR_WX = {1:'水',6:'水',2:'火',7:'火',3:'木',8:'木',4:'金',9:'金',5:'土',0:'土'};
const FLOOR_TIP = {
  '水':'建议选2/7层(火)或3/8层(木)','火':'建议选1/6层(水)或4/9层(金)',
  '木':'建议选4/9层(金)或5/0层(土)','金':'建议选2/7层(火)或3/8层(木)',
  '土':'建议选1/6层(水)或3/8层(木)'
};
const MOUNTAIN_WX = {
  '壬':{水:3},'子':{水:3},'癸':{水:3},'丑':{土:2,木:1},'艮':{土:2,木:1},
  '寅':{土:2,木:1},'甲':{木:3},'卯':{木:3},'乙':{木:3},'辰':{木:2,火:1},
  '巽':{木:2,火:1},'巳':{木:2,火:1},'丙':{火:3},'午':{火:3},'丁':{火:3},
  '未':{土:2,金:1},'坤':{土:2,金:1},'申':{土:2,金:1},'庚':{金:3},'酉':{金:3},
  '辛':{金:3},'戌':{金:2,水:1},'乾':{金:2,水:1},'亥':{金:2,水:1}
};
const MOUNTAIN_24 = ['子','癸','丑','艮','寅','甲','卯','乙','辰','巽','巳','丙','午','丁','未','坤','申','庚','酉','辛','戌','乾','亥','壬'];
const BODY_MAP = {
  木:{strong:['肝火偏旺，易急躁发怒','头部易胀痛，血压需关注'],weak:['决断力不足，容易反复纠结','视物模糊，眼睛易疲劳','头晕目眩，肝气郁结']},
  火:{strong:['心烦失眠，口舌生疮','面色偏红，易上火冒痘'],weak:['手脚冰冷，缺乏热情','表达欲低，不善交际','心脑血管供血不足，易头晕']},
  土:{strong:['思虑过重，脾胃积滞','性格固执，不易变通'],weak:['消化不良，肌肉松弛','缺乏主见，易受人影响']},
  金:{strong:['呼吸道敏感，皮肤干燥','过于理性，缺乏共情'],weak:['魄力不足，易悲伤忧虑','免疫力偏低，易感冒']},
  水:{strong:['肾气不足，水肿虚胖','恐惧感重，缺乏安全感'],weak:['腰膝酸软，记忆力减退','耳鸣，夜尿频繁']}
};
const EMOTION_MAP = {
  木:{strong:'急躁、易怒、竞争心强',weak:'犹豫不决、缺乏决断力'},
  火:{strong:'兴奋过度、失眠多梦',weak:'冷漠、缺乏激情'},
  土:{strong:'思虑过度、固执己见',weak:'缺乏主见、随波逐流'},
  金:{strong:'严肃刻板、缺乏温情',weak:'多愁善感、容易悲伤'},
  水:{strong:'恐惧不安、杞人忧天',weak:'缺乏安全感、记忆力差'}
};
const COLD_BODY = ['四肢寒凉，下肢常年冰冷','喜暖怕冷，冬季难熬'];
const HOT_BODY = ['口干舌燥，咽喉不适','喜凉怕热，夏季难熬'];

// ==================== 五行二元吉煞区分（文档2.3） ====================
const WX_DUALITY = {
  火: { mild: '滋养温和火', fierce: '躁动燥烈火（不计调候加分）' },
  水: { mild: '平缓活水', fierce: '寒湿煞水' },
  木: { mild: '吉木疏林', fierce: '阴木煞气' },
  金: { mild: '平缓金气', fierce: '金煞' },
  土: { mild: '吉土', fierce: '滞土煞气' }
};

// ==================== 工具函数 ====================

/**
 * 解析喜忌字符串，提取纯五行数组
 * @param {string} str - 如 "火、木(暖局驱寒)" → ["火","木"]
 * @returns {string[]}
 */
function parseXiJi(str) {
  if (!str) return [];
  const result = [];
  str.split('、').forEach(function(e) {
    var el = e.trim().charAt(0);
    if ('木火土金水'.indexOf(el) >= 0) result.push(el);
  });
  return result;
}

/**
 * 判断年份是否为闰年
 * @param {number} year
 * @returns {boolean}
 */
function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || (year % 400 === 0);
}

/**
 * 获取某年总天数
 * @param {number} year
 * @returns {number}
 */
function daysInYear(year) {
  return isLeapYear(year) ? 366 : 365;
}

// ==================== 八字计算 ====================

/**
 * 获取节气日（简化版，精确到日）
 * @param {number} y - 年份
 * @param {number} m - 月份
 * @returns {number} 节气日期
 */
function jieqiDay(y, m) {
  if (m === 1) return 6;
  if (m === 2) return isLeapYear(y) ? 4 : 5;
  if (m === 3) return 6;
  if (m === 4) return 5;
  if (m === 5) return 6;
  if (m === 6) return 6;
  if (m === 7) return 7;
  if (m === 8) return 8;
  if (m === 9) return 8;
  if (m === 10) return 9;
  if (m === 11) return 8;
  if (m === 12) return 7;
  return 0;
}

/**
 * 计算从公元1年1月1日到指定日期的累计天数
 * @param {number} y
 * @param {number} m
 * @param {number} d
 * @returns {number}
 */
function exactDays(y, m, d) {
  var monthDays = [0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  var days = 0;
  for (var i = 1; i < y; i++) {
    days += daysInYear(i);
  }
  for (var i = 1; i < m; i++) {
    days += monthDays[i];
    if (i === 2 && isLeapYear(y)) days++;
  }
  days += d - 1;
  return days;
}

/**
 * 计算四柱八字
 * @param {number} y - 公历年份
 * @param {number} m - 公历月份
 * @param {number} d - 公历日期
 * @param {number} h - 小时(0-23)
 * @returns {object}
 */
function calcBazi(y, m, d, h) {
  // 年柱（以立春为界）
  var ly = y;
  var lc = jieqiDay(y, 2);
  if (m < 2 || (m === 2 && d < lc)) ly--;
  var ys = (ly - 4) % 10;
  var yb = (ly - 4) % 12;

  // 月柱（以节气为界）
  var jieqiArr = [
    { m: 2, d: lc, mi: 0 },
    { m: 3, d: jieqiDay(y, 3), mi: 1 },
    { m: 4, d: jieqiDay(y, 4), mi: 2 },
    { m: 5, d: jieqiDay(y, 5), mi: 3 },
    { m: 6, d: jieqiDay(y, 6), mi: 4 },
    { m: 7, d: jieqiDay(y, 7), mi: 5 },
    { m: 8, d: jieqiDay(y, 8), mi: 6 },
    { m: 9, d: jieqiDay(y, 9), mi: 7 },
    { m: 10, d: jieqiDay(y, 10), mi: 8 },
    { m: 11, d: jieqiDay(y, 11), mi: 9 },
    { m: 12, d: jieqiDay(y, 12), mi: 10 },
    { m: 1, d: jieqiDay(y + 1, 1), mi: 11 }  // 修正：小寒属次年
  ];
  var mi = 11;
  for (var i = 0; i < jieqiArr.length; i++) {
    var jq = jieqiArr[i];
    if (m > jq.m || (m === jq.m && d >= jq.d)) {
      mi = jq.mi;
    } else {
      break;
    }
  }
  var ms = (ys * 2 + mi + 2) % 10;
  var mb = (mi + 2) % 12;

  // 日柱（以1900年1月1日为基准）
  var diff = exactDays(y, m, d) - exactDays(1900, 1, 1);
  var ds = (diff % 10 + 10) % 10;
  var db = ((diff % 12 + 10) % 12 + 12) % 12;

  // 时柱
  var hb = Math.floor((h + 1) / 2) % 12;
  var hs = (ds * 2 + hb) % 10;

  return {
    year: STEMS[ys] + BRANCHES[yb],
    month: STEMS[ms] + BRANCHES[mb],
    day: STEMS[ds] + BRANCHES[db],
    hour: STEMS[hs] + BRANCHES[hb],
    stems: [STEMS[ys], STEMS[ms], STEMS[ds], STEMS[hs]],
    branches: [BRANCHES[yb], BRANCHES[mb], BRANCHES[db], BRANCHES[hb]],
    stemIdx: [ys, ms, ds, hs],
    branchIdx: [yb, mb, db, hb],
    dayStem: STEMS[ds],
    monthBranch: BRANCHES[mb]
  };
}

// ==================== 寒燥四级分级（文档2.4） ====================

/**
 * 寒燥等级判定及动态权重分配
 * @param {number} cold - 寒分值
 * @param {number} warm - 暖分值
 * @returns {{level: string, tiaoHouWeight: number, fuYiWeight: number}}
 */
function getColdHeatLevel(cold, warm) {
  if (cold >= 6 && warm <= 1) return { level: '极端寒湿', tiaoHouWeight: 0.50, fuYiWeight: 0.25 };
  if (cold >= 4 && warm <= 1) return { level: '中度寒湿', tiaoHouWeight: 0.38, fuYiWeight: 0.32 };
  if (cold >= 2 && warm <= 1) return { level: '轻度偏寒', tiaoHouWeight: 0.25, fuYiWeight: 0.40 };
  if (warm >= 6 && cold <= 1) return { level: '极端燥热', tiaoHouWeight: 0.50, fuYiWeight: 0.25 };
  if (warm >= 4 && cold <= 1) return { level: '中度燥热', tiaoHouWeight: 0.38, fuYiWeight: 0.32 };
  if (warm >= 2 && cold <= 1) return { level: '轻度偏热', tiaoHouWeight: 0.25, fuYiWeight: 0.40 };
  return { level: '四季平和', tiaoHouWeight: 0, fuYiWeight: 0.55 };
}

// ==================== 八字命格全面分析 ====================

/**
 * 分析八字命格，输出喜忌、体质、情绪、健康建议
 * @param {number} y - 公历年份
 * @param {number} m - 公历月份
 * @param {number} d - 公历日期
 * @param {number} h - 小时(0-23)
 * @param {string} gender - 性别
 * @returns {object}
 */
function analyzeBazi(y, m, d, h, gender) {
  var bz = calcBazi(y, m, d, h);
  var stems = bz.stems;
  var branches = bz.branches;
  var stemIdx = bz.stemIdx;
  var branchIdx = bz.branchIdx;
  var monthZhi = branches[1];
  var dayWx = SWX[stemIdx[2]];
  var monthWx = BWX[branchIdx[1]];

  // 全局五行统计
  var five = { 木: 0, 火: 0, 土: 0, 金: 0, 水: 0 };
  stems.forEach(function(s, i) {
    var w = SWX[stemIdx[i]];
    if (w) five[w]++;
  });
  branches.forEach(function(z, i) {
    var w = BWX[branchIdx[i]];
    if (w) five[w]++;
  });

  // 寒暖量化打分
  var cold = 0, warm = 0;
  if (monthZhi === '丑') cold += 3;
  else if (monthZhi === '子') cold += 3;
  else if (monthZhi === '亥') cold += 2;
  else if (monthZhi === '午') warm += 3;
  else if (monthZhi === '巳') warm += 2;
  else if (monthZhi === '未') warm += 2;
  else if (['寅', '卯', '辰'].indexOf(monthZhi) >= 0) warm += 1;
  else if (['申', '酉', '戌'].indexOf(monthZhi) >= 0) cold += 1;

  stems.forEach(function(s) {
    if (s === '壬' || s === '癸') cold += 1.5;
    if (s === '丙' || s === '丁') warm += 1.5;
    if (s === '庚' || s === '辛') cold += 0.8;
    if (s === '甲' || s === '乙') warm += 0.5;
  });
  branches.forEach(function(z) {
    if (z === '子' || z === '亥') cold += 1.2;
    if (z === '巳' || z === '午') warm += 1.2;
    if (z === '寅' || z === '卯') warm += 0.5;
    if (z === '申' || z === '酉') cold += 0.5;
  });

  var coldHeat = getColdHeatLevel(cold, warm);

  // 五行强弱分类
  var strongEl = [], weakEl = [];
  for (var el in five) {
    if (five[el] >= 3) strongEl.push(el);
    if (five[el] <= 1) weakEl.push(el);
  }

  // 日主旺衰判定
  var rel = WX_RELATION[dayWx];
  var dayLoseOrder = rel && (monthWx === rel['克'] || monthWx === rel['被克']);
  var maxWx = '', maxVal = 0;
  for (var e in five) {
    if (five[e] > maxVal) { maxVal = five[e]; maxWx = e; }
  }

  var hasRoot = branches.some(function(z, i) { return BWX[branchIdx[i]] === dayWx; });
  var hasSupport = stems.some(function(s, i) { return i !== 2 && SWX[stemIdx[i]] === dayWx; });
  var supportCut = !hasRoot && !hasSupport;

  // 从格三要件判定
  var isCong = dayLoseOrder && maxVal >= 4 && maxVal >= five[dayWx] * 3 && supportCut;
  var isCold = cold >= 4;

  var imb, xi, ji, gridType = '';

  if (isCong) {
    // ===== 从格逻辑 =====
    var ventWx = WX_RELATION[maxWx] ? WX_RELATION[maxWx]['生'] : null;
    var ventSurvive = 0;

    if (ventWx) {
      stems.forEach(function(s, i) {
        if (SWX[stemIdx[i]] === ventWx) ventSurvive += 3;
      });
      branches.forEach(function(z, i) {
        if (BWX[branchIdx[i]] === ventWx) ventSurvive += 3;
      });
      branches.forEach(function(z, i) {
        var hidden = HIDDEN_STEMS[z] || [];
        hidden.forEach(function(hs, hi) {
          if (hi === 0) return;
          var hwx = SWX[STEMS.indexOf(hs)];
          if (hwx === ventWx) {
            if (hi === 1) ventSurvive += 2;
            else ventSurvive += 1;
          }
        });
      });

      // 克泄秀者（被克 = 克我者）
      var killer = WX_RELATION[ventWx] ? WX_RELATION[ventWx]['被克'] : null;
      if (killer) {
        stems.forEach(function(s, i) {
          if (SWX[stemIdx[i]] === killer && i !== 2) ventSurvive -= 2;
        });
        branches.forEach(function(z, i) {
          if (BWX[branchIdx[i]] === killer) ventSurvive -= 1;
        });
        branches.forEach(function(z, i) {
          var hidden = HIDDEN_STEMS[z] || [];
          hidden.forEach(function(hs, hi) {
            if (hi === 0) return;
            var hwx = SWX[STEMS.indexOf(hs)];
            if (hwx === killer) {
              if (hi === 1) ventSurvive -= 1;
              else ventSurvive -= 0.5;
            }
          });
        });
      }
    }

    var ventExists = ventSurvive >= 1;

    // 有情度计算
    var coldScore = Math.max(-2, Math.min(2,
      cold >= 6 ? -2 : cold >= 4 ? -1 : cold >= 2 ? 0 : warm >= 6 ? 2 : warm >= 4 ? 1 : 0
    ));
    var dryScore = 0;
    if (five['土'] >= 4 && cold >= 4) dryScore = -2;
    else if (five['土'] >= 3 && cold >= 3) dryScore = -1;
    else if (five['土'] >= 3 && warm >= 3) dryScore = -1;
    else if (five['水'] >= 4 && cold >= 4) dryScore = -2;

    var lifeScore = 0;
    var hasTrappedWood = weakEl.indexOf('木') >= 0 && five['木'] <= 1 && strongEl.indexOf('土') >= 0 && five['土'] >= 4;
    var hasTrappedFire = weakEl.indexOf('火') >= 0 && five['火'] <= 1 && strongEl.indexOf('水') >= 0 && five['水'] >= 4;
    if (hasTrappedWood || hasTrappedFire) lifeScore = -2;
    else if ((weakEl.indexOf('木') >= 0 && five['木'] <= 1) || (weakEl.indexOf('火') >= 0 && five['火'] <= 1)) lifeScore = -1;

    var dayScore = supportCut ? 2 : 0;
    if (!supportCut && hasRoot && hasSupport) dayScore = -1;

    var totalScore = +(coldScore * 0.4 + dryScore * 0.3 + lifeScore * 0.2 + dayScore * 0.1).toFixed(2);

    // 从格喜忌推导
    // 活旺从格：喜旺神 + 生旺神者（被生）；忌克旺神者（被克）+ 生扶日主者
    // 死旺淤堵格：喜木、火疏通破局；忌金、土、水
    var shengWang = WX_RELATION[maxWx] ? WX_RELATION[maxWx]['被生'] : '';
    var keWang = WX_RELATION[maxWx] ? WX_RELATION[maxWx]['被克'] : '';

    if (ventExists && totalScore >= 1.2) {
      gridType = '活旺从格';
      xi = maxWx + '、' + shengWang;
      ji = keWang + '、' + dayWx;
    } else if (ventExists && totalScore >= 0.6) {
      gridType = '偏向活旺';
      xi = maxWx + '、' + shengWang;
      ji = keWang + '、' + dayWx;
    } else if (!ventExists || totalScore <= -0.6) {
      gridType = '死旺淤堵格';
      xi = '火、木(破局暖局)';
      ji = '金、土、水';
    } else {
      gridType = '偏向死旺';
      xi = '火、木(破局为主)';
      ji = '金、土、水';
    }
    imb = gridType + '，' + maxWx + '旺成势，有情度' + totalScore;

  } else {
    // ===== 普通扶抑格逻辑 =====
    var imbT, xiT, jiT;
    if (cold >= 6 && warm <= 1) {
      imbT = '极端寒湿格局'; xiT = '火、木(暖局驱寒)'; jiT = '金、水';
    } else if (cold >= 4 && warm <= 1) {
      imbT = '中度寒湿格局'; xiT = '火、木(暖局驱寒)'; jiT = '金、水';
    } else if (cold >= 2 && warm <= 1) {
      imbT = '轻度偏寒格局'; xiT = '火、木(微暖调候)'; jiT = '金、水';
    } else if (warm >= 6 && cold <= 1) {
      imbT = '极端燥热格局'; xiT = '水、金(润燥降温)'; jiT = '火、土';
    } else if (warm >= 4 && cold <= 1) {
      imbT = '中度燥热格局'; xiT = '水、金(润燥降温)'; jiT = '火、木';
    } else if (warm >= 2 && cold <= 1) {
      imbT = '轻度偏热格局'; xiT = '水、金(微凉调候)'; jiT = '火、土';
    } else {
      imbT = '四季平和格局';
      if (strongEl.length > 0 && weakEl.length > 0) {
        xiT = weakEl.join('、');
        jiT = strongEl.join('、');
        imbT += '，' + strongEl.join('') + '重' + weakEl.join('') + '弱';
      } else {
        xiT = '均衡补充';
        jiT = '避免过旺';
      }
    }
    imb = imbT;
    xi = xiT;
    ji = jiT;
  }

  // 体质-情绪-健康画像
  var bodyFeatures = [], emotions = [];
  var bodyRoot = '';

  if (isCong) {
    bodyRoot = maxWx + '旺成势，日主' + dayWx + '从弱';
    if (BODY_MAP[maxWx] && BODY_MAP[maxWx].strong) {
      bodyFeatures.push.apply(bodyFeatures, BODY_MAP[maxWx].strong.slice(0, 2));
    }
    if (EMOTION_MAP[maxWx]) emotions.push(EMOTION_MAP[maxWx].strong);

    var shengWx = WX_RELATION[maxWx] ? WX_RELATION[maxWx]['被生'] : null;
    if (shengWx && BODY_MAP[shengWx] && BODY_MAP[shengWx].strong) {
      bodyFeatures.push(BODY_MAP[shengWx].strong[0]);
    }

    var weakCount = 0;
    weakEl.forEach(function(e) {
      if (e !== maxWx && e !== shengWx && weakCount < 3 && BODY_MAP[e] && BODY_MAP[e].weak) {
        bodyFeatures.push(BODY_MAP[e].weak[0]);
        weakCount++;
      }
    });
    weakEl.forEach(function(e) {
      if (EMOTION_MAP[e] && emotions.length < 4) emotions.push(EMOTION_MAP[e].weak);
    });

    if (gridType.indexOf('死旺') >= 0) {
      bodyFeatures.push('旺神淤堵，气机不畅');
      emotions.push('内心压抑');
    }
    if (gridType.indexOf('活旺') >= 0 || gridType.indexOf('偏向活旺') >= 0) {
      bodyFeatures.push('日主顺从旺势，气机流畅');
      emotions.push('外在顺畅');
    }
  } else {
    strongEl.forEach(function(e) {
      if (BODY_MAP[e] && BODY_MAP[e].strong) {
        bodyFeatures.push.apply(bodyFeatures, BODY_MAP[e].strong.slice(0, 2));
      }
      if (EMOTION_MAP[e]) emotions.push(EMOTION_MAP[e].strong);
    });
    weakEl.forEach(function(e) {
      if (BODY_MAP[e] && BODY_MAP[e].weak) {
        bodyFeatures.push.apply(bodyFeatures, BODY_MAP[e].weak.slice(0, 1));
      }
      if (EMOTION_MAP[e]) emotions.push(EMOTION_MAP[e].weak);
    });
    if (isCold && cold >= 4) {
      bodyFeatures.push.apply(bodyFeatures, COLD_BODY);
    } else if (warm >= 4) {
      bodyFeatures.push.apply(bodyFeatures, HOT_BODY);
    }
  }

  if (bodyFeatures.length === 0) {
    bodyFeatures.push('无明显偏颇，体质较好');
    emotions.push('情绪稳定');
    bodyRoot = '五行流通，寒热均衡';
  }
  if (!bodyRoot) {
    bodyRoot = (strongEl.length > 0 ? strongEl.join('') + '过旺，' : '') +
               (weakEl.length > 0 ? weakEl.join('') + '偏弱' : '');
  }

  // 健康建议
  var healthAdvice = '';
  if (gridType.indexOf('死旺') >= 0) {
    healthAdvice = '用火暖局、用木疏土，优先选择日照充足的小区。';
  } else if (isCong) {
    healthAdvice = '顺势而为，选择' + maxWx + '气场旺盛的小区。';
  } else if (isCold && weakEl.indexOf('火') >= 0) {
    healthAdvice = '优先选择日照充足、火气场旺盛的小区。';
  } else if (warm >= 4 && weakEl.indexOf('水') >= 0) {
    healthAdvice = '优先选择近水绿植的小区。';
  }
  if (!healthAdvice) healthAdvice = '选择配套完善的小区即可。';

  var climateNote = cold >= 4 ? '冬季出生，水寒为害' : warm >= 4 ? '夏季出生，火燥为害' : '气候温和';
  var dateStr = y + '年' + m + '月' + d + '日' + h + '时';

  var needDesc;
  if (isCong) {
    needDesc = '从格顺势，需' + maxWx + '气场旺盛';
  } else {
    needDesc = isCold ? '体质偏寒，需温暖日照' : warm >= 4 ? '体质偏热，需清凉通风' : '寒热平衡，重点补充偏弱五行';
  }

  return {
    dateStr: dateStr,
    gender: gender || '女',
    four: bz.year + ' ' + bz.month + ' ' + bz.day + ' ' + bz.hour,
    dayGan: stems[2],
    dayWx: dayWx,
    fiveCount: five,
    imbalanceLevel: imb,
    xi: xi,
    ji: ji,
    bodyRoot: bodyRoot,
    bodyFeatures: bodyFeatures,
    emotions: emotions,
    healthAdvice: healthAdvice,
    climateNote: climateNote,
    needDesc: needDesc,
    isCold: isCold,
    strongEl: strongEl,
    weakEl: weakEl,
    isCong: isCong,
    gridType: gridType,
    maxWx: maxWx,
    cold: cold,
    warm: warm,
    coldHeatLevel: coldHeat.level,
    tiaoHouWeight: coldHeat.tiaoHouWeight,
    fuYiWeight: coldHeat.fuYiWeight
  };
}

// ==================== 地理计算 ====================

var CENTER_LNG = 116.397;
var CENTER_LAT = 39.916;
var DIR_NAMES = ['北', '北偏东', '东北', '东偏北', '东', '东偏南', '东南', '南偏东', '南', '南偏西', '西南', '西偏南', '西', '西偏北', '西北', '北偏西'];

/**
 * 计算小区相对于市中心的24山方位
 * @param {number} lng - 经度
 * @param {number} lat - 纬度
 * @returns {string}
 */
function calcDirection(lng, lat) {
  var dx = lng - CENTER_LNG;
  var dy = lat - CENTER_LAT;
  var angle = Math.atan2(dx, dy) * 180 / Math.PI;
  if (angle < 0) angle += 360;
  var idx = Math.floor((angle + 7.5) / 15) % 24;
  var mountain = MOUNTAIN_24[idx];
  var wx = MOUNTAIN_WX[mountain];
  var parts = [];
  for (var e in wx) {
    if (wx[e] > 0) parts.push(e + '+' + wx[e]);
  }
  var dirIdx = Math.floor((angle + 11.25) / 22.5) % 16;
  var dirName = DIR_NAMES[dirIdx];
  return dirName + '（' + mountain + '山，' + parts.join(' ') + '）';
}

/**
 * 解析方向字符串中的山向五行
 * @param {string} dirStr
 * @returns {{木:number,火:number,土:number,金:number,水:number}}
 */
function parseDirection(dirStr) {
  var result = { 木: 0, 火: 0, 土: 0, 金: 0, 水: 0 };
  if (!dirStr) return result;
  var shanMatch = dirStr.match(/([甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥])山/);
  if (shanMatch) {
    var ch = shanMatch[1];
    var wx = MOUNTAIN_WX[ch];
    if (wx) {
      for (var e in wx) result[e] += wx[e];
    }
  }
  for (var e in result) {
    result[e] = Math.min(3, result[e]);
  }
  return result;
}

/**
 * 计算形峦折扣系数（山向与形峦的生克泄关系）
 * @param {string} dirMountain - 坐山
 * @param {string} formElement - 形峦五行
 * @returns {number}
 */
function getFormDiscount(dirMountain, formElement) {
  var shengMap = { '木': '火', '火': '土', '土': '金', '金': '水', '水': '木' };
  var keMap = { '木': '土', '火': '金', '土': '水', '金': '木', '水': '火' };
  var xieMap = { '木': '水', '火': '木', '土': '火', '金': '土', '水': '金' };
  var dirWx = MOUNTAIN_WX[dirMountain] || {};
  var dirMainE = '', dirMaxV = 0;
  for (var e2 in dirWx) {
    if (dirWx[e2] > dirMaxV) { dirMaxV = dirWx[e2]; dirMainE = e2; }
  }
  if (!dirMainE) return 1.0;
  if (shengMap[dirMainE] === formElement) return 1.4;
  if (xieMap[dirMainE] === formElement) return 0.6;
  if (keMap[dirMainE] === formElement) return 0.3;
  return 1.0;
}

/**
 * 公园规模基础分
 * @param {number} scale
 * @returns {number}
 */
function getParkScaleBase(scale) {
  if (scale >= 8) return 8;
  if (scale >= 6) return 6;
  if (scale >= 4) return 4;
  return 2;
}

/**
 * 公园距离衰减系数
 * @param {number} dist - 距离(米)
 * @returns {number}
 */
function getParkDistMultiplier(dist) {
  if (dist < 500) return 1.2;
  if (dist <= 800) return 1.0;
  return 0.8;
}

/**
 * 地铁煞气扣分
 * @param {number} dist - 距离(米)
 * @returns {number}
 */
function getMetroPenalty(dist) {
  if (dist < 500) return -1;
  if (dist < 1000) return -0.5;
  return 0;
}

/**
 * 近水寒湿扣分
 * @param {number} dist - 距离(米)
 * @returns {number}
 */
function getWaterPenalty(dist) {
  if (dist < 500) return -1;
  return 0;
}

// 板块基底五行数据库
var PLATE_WX_DB = {
  "奥森": { 木: 9, 火: 3, 土: 4, 金: 2, 水: 7 },
  "望京": { 木: 3, 火: 7, 土: 5, 金: 8, 水: 2 },
  "新北苑": { 木: 6, 火: 4, 土: 6, 金: 3, 水: 5 },
  "其他": { 木: 5, 火: 5, 土: 5, 金: 5, 水: 5 }
};

/**
 * 综合计算房源五行气场（板块基底 + 形峦配套 + 山向方位）
 * 公式：单五行总分 = 板块基底×0.2 + 外部配套×0.3 + 方位山向×1.5
 * @param {object} house - 房源对象
 * @returns {{木:number,火:number,土:number,金:number,水:number}}
 */
function computeWx(house) {
  var res = { 木: 0, 火: 0, 土: 0, 金: 0, 水: 0 };
  var dirWx = parseDirection(house.dir);
  var plate = PLATE_WX_DB[house.plate] || PLATE_WX_DB['其他'];

  var dirMountain = '';
  var dirMatch = house.dir.match(/([甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥])山/);
  if (dirMatch) dirMountain = dirMatch[1];

  var formScore = { 木: 0, 火: 0, 土: 0, 金: 0, 水: 0 };

  // 公园/绿化 → 木
  if (house.park >= 2) {
    var parkBase = getParkScaleBase(house.parkScale || 6);
    var woodDiscount = getFormDiscount(dirMountain, '木');
    var distMult = getParkDistMultiplier(house.parkDist || 800);
    formScore['木'] = +(parkBase * woodDiscount * distMult).toFixed(1);
  } else if (house.park >= 1) {
    formScore['木'] = 1;
  }

  // 日照/商业 → 火
  if (house.fireType === 'mild') formScore['火'] = 1.5;
  else formScore['火'] = 0;

  // 学区/医院 → 土
  if (house.school && house.school.indexOf('暂无') < 0) formScore['土'] += 0.5;
  if (house.hosp && house.hosp.indexOf('三甲') >= 0) formScore['土'] += 0.5;

  // 道路/地铁 → 金
  var metalDiscount = getFormDiscount(dirMountain, '金');
  if (house.road < 200) formScore['金'] = +(2 * metalDiscount).toFixed(1);
  else if (house.road < 500) formScore['金'] = +(1 * metalDiscount).toFixed(1);

  // 水系 → 水
  var waterDiscount = getFormDiscount(dirMountain, '水');
  if (house.water < 400) formScore['水'] = +(2 * waterDiscount).toFixed(1);
  else if (house.water < 800) formScore['水'] = +(1 * waterDiscount).toFixed(1);

  // 加权合成：板块基底×0.2 + 外部配套×0.3 + 方位山向×1.5
  var elements = ['木', '火', '土', '金', '水'];
  for (var i = 0; i < elements.length; i++) {
    var e = elements[i];
    var dv = dirWx[e] || 0;
    var fv = formScore[e] || 0;
    var pv = plate[e] || 5;
    var raw = dv * 1.5 + fv * 0.3 + pv * 0.2;
    res[e] = +Math.min(10, Math.max(0, raw)).toFixed(1);
  }
  return res;
}

var FIERCE_HEAT_RATIO = 0.6;

// ==================== 五行匹配评分（文档4.1-4.6） ====================

/**
 * 五行体感匹配分（满分10分）
 * 优先级：调候层 > 扶抑层 > 流通修正层 > 户型微调层
 * @param {object} bazi - 八字分析结果
 * @param {object} wx - 房源五行分值
 * @param {object} house - 房源对象
 * @param {string|number} floor - 楼层
 * @returns {{score:number, xiList:string[], jiList:string[], raw:string, detail:string[]}}
 */
function matchScore10(bazi, wx, house, floor) {
  // 从格分流
  if (bazi.isCong) {
    return matchScoreCong(bazi, wx, house, floor);
  }

  var xiList = parseXiJi(bazi.xi);
  var jiList = parseXiJi(bazi.ji);
  if (xiList.length === 0) { xiList = ['火', '木']; }
  if (jiList.length === 0) { jiList = ['金', '水']; }

  var tiaoHou = xiList[0];
  var tiaoHouWeight = bazi.tiaoHouWeight || 0.38;
  var fuYiWeight = bazi.fuYiWeight || 0.32;
  var balWeight = Math.max(0, 1 - tiaoHouWeight - fuYiWeight);

  var score = 0;
  var detail = [];
  var fierceNote = [];

  // ========== 第一层：调候层（核心喜神，权重×2.0） ==========
  var coreXi = xiList.slice(0, 2);
  coreXi.forEach(function(e) {
    var val = wx[e] || 0;
    // 燥烈火不计调候加分
    if (e === '火' && house.fireType === 'fierce') {
      val = val * FIERCE_HEAT_RATIO;
      fierceNote.push('武火暖局×0.6计入(' + (+val.toFixed(1)) + '分)，不计调候加分');
    }
    var weight = (e === tiaoHou) ? 2.0 * tiaoHouWeight : 1.0 * tiaoHouWeight;
    score += val * weight;

    if (val <= 0.5) {
      score -= 3 * tiaoHouWeight;
      detail.push(e + '气极度缺乏(' + val + ')，调候喜神严重不足');
    } else if (val <= 1.0) {
      score -= 2 * tiaoHouWeight;
      detail.push(e + '气严重缺乏(' + val + ')，调候喜神不足');
    } else if (val <= 1.5) {
      score -= 1 * tiaoHouWeight;
      detail.push(e + '气偏弱(' + val + ')，调候喜神略弱');
    } else if (val >= 5) {
      detail.push(e + '气旺盛(' + val + ')，调候喜神充沛');
    }
  });

  // ========== 第二层：扶抑层（全部喜神加分，忌神扣分） ==========
  xiList.forEach(function(e) {
    var val = wx[e] || 0;
    if (e === '火' && house.fireType === 'fierce') val = val * FIERCE_HEAT_RATIO;
    score += val * fuYiWeight;
  });
  jiList.forEach(function(e) {
    score -= (wx[e] || 0) * fuYiWeight;
    var jiVal = wx[e] || 0;
    if (jiVal >= 4) detail.push(e + '气过旺(' + jiVal + ')，忌神强盛');
    else if (jiVal >= 2) detail.push(e + '气中等(' + jiVal + ')，忌神有影响');
  });

  // ========== 第三层：流通修正层（煞气扣分） ==========
  // 近水寒湿
  var waterDist = house.parkDist || house.water || 1500;
  var waterPen = getWaterPenalty(waterDist);
  if (waterPen < 0 && bazi.isCold && jiList.indexOf('水') >= 0) {
    detail.push('水系距' + waterDist + 'm，近水寒湿(' + waterPen + ')');
    score += waterPen * balWeight;
  }

  // 声光煞气
  if (house.fireType === 'fierce') {
    if (house.road < 200 && house.shop >= 3) {
      score -= 2 * balWeight;
      detail.push('临主干道+大型商业，动燥火煞');
    } else if (house.shop >= 2) {
      score -= 0.5 * balWeight;
      detail.push('社区底商动燥火煞轻微');
    }
  }
  if (house.noiseLevel === 2) {
    score -= 2 * balWeight;
    detail.push('声光煞气严重');
  } else if (house.noiseLevel === 1) {
    score -= 0.5 * balWeight;
    detail.push('声光煞气轻微');
  }

  // 地铁动气煞
  var metroDist = house.metroDist || house.subway || 1000;
  var metroPen = getMetroPenalty(metroDist);
  if (metroPen < 0) {
    detail.push('地铁站动气煞(' + metroDist + 'm)' + metroPen + '分');
    score += metroPen * balWeight;
  }

  // ========== 第四层：户型楼层微调 ==========
  var flNum = parseInt(floor, 10) || 5;
  var flWx = FLOOR_WX[flNum % 10];
  if (flWx) {
    var floorStrength = 0.5;
    if (flNum >= 4 && flNum <= 9) floorStrength = 0.75;
    else if (flNum >= 10) floorStrength = 1.0;

    if (xiList.indexOf(flWx) >= 0) {
      score += floorStrength;
      detail.push('楼层' + flNum + '层属' + flWx + '，为喜神(+' + floorStrength + ')');
    } else if (jiList.indexOf(flWx) >= 0) {
      score -= floorStrength;
      detail.push('楼层' + flNum + '层属' + flWx + '，为忌神(-' + floorStrength + ')');
    }
  }

  // 标准化到0-10分
  var mapped = Math.round(Math.min(10, Math.max(0, (score + 5) * 0.8)));
  return {
    score: mapped,
    xiList: xiList,
    jiList: jiList,
    raw: score.toFixed(1),
    detail: fierceNote.concat(detail)
  };
}

// ==================== 从格匹配评分（文档附录5.3） ====================

/**
 * 从格专用五行匹配评分
 * @param {object} bazi
 * @param {object} wx
 * @param {object} house
 * @param {string|number} floor
 * @returns {{score:number, xiList:string[], jiList:string[], raw:string, detail:string[]}}
 */
function matchScoreCong(bazi, wx, house, floor) {
  var isDeadCong = bazi.gridType && bazi.gridType.indexOf('死旺') >= 0;
  var xiList = parseXiJi(bazi.xi);
  var jiList = parseXiJi(bazi.ji);
  var score = 0;
  var detail = [];

  if (isDeadCong) {
    // 死旺淤堵格：喜木、火疏通破局
    var woodVal = wx['木'] || 0;
    var fireVal = wx['火'] || 0;
    var breakBonus = woodVal * 1.5 + fireVal * 1.5 + 1;
    score += breakBonus;
    detail.push('死旺淤堵格：木' + woodVal + '+火' + fireVal + '疏通破局(+' + breakBonus.toFixed(1) + ')');

    ['金', '土', '水'].forEach(function(e) {
      var v = wx[e] || 0;
      score -= v * 1.2;
      if (v >= 3) detail.push(e + '气过旺(' + v + ')，加重淤堵(-' + (v * 1.2).toFixed(1) + ')');
    });
  } else {
    // 活旺从格：喜旺神+生旺神者
    xiList.forEach(function(e) {
      var v = wx[e] || 0;
      score += v * 2;
      if (v >= 4) detail.push(e + '气充沛(' + v + ')，顺势加分(+' + (v * 2).toFixed(1) + ')');
    });
    jiList.forEach(function(e) {
      var v = wx[e] || 0;
      score -= v * 1.5;
      if (v >= 3) detail.push(e + '气过旺(' + v + ')，逆势扣分(-' + (v * 1.5).toFixed(1) + ')');
    });
  }

  // 楼层微调
  var flNum = parseInt(floor, 10) || 5;
  var flWx = FLOOR_WX[flNum % 10];
  if (flWx) {
    if (isDeadCong && (flWx === '木' || flWx === '火')) {
      score += 0.5;
      detail.push('楼层' + flNum + '层属' + flWx + '，助疏通(+0.5)');
    } else if (!isDeadCong && xiList.indexOf(flWx) >= 0) {
      score += 0.5;
      detail.push('楼层' + flNum + '层属' + flWx + '，助旺神(+0.5)');
    }
  }

  var mapped = Math.round(Math.min(10, Math.max(0, (score + 5) * 0.8)));
  return {
    score: mapped,
    xiList: xiList,
    jiList: jiList,
    raw: score.toFixed(1),
    detail: detail
  };
}

// ==================== 市场趋势分析 ====================

/**
 * 基于历史成交数据分析市场趋势
 * @param {Array} hist - [{p:价格, d:成交量}]
 * @returns {string}
 */
function analyzeTrend(hist) {
  if (!hist || hist.length < 2) return '成交数据不足（需≥2年），不参与趋势评估。';
  var N = hist.length;
  var firstPrice = hist[0].p;
  var lastPrice = hist[N - 1].p;
  var pChange = +(((lastPrice - firstPrice) / firstPrice * 100).toFixed(1));
  var dealsChange = 0;
  if (N >= 2) {
    dealsChange = hist[N - 1].d - hist[0].d;
  }

  var status = '';
  if (Math.abs(pChange) < 3) status = '量价平稳';
  else if (pChange < -3 && dealsChange < -2) status = '价跌量缩';
  else if (pChange < -3 && dealsChange > 2) status = '价跌量增';
  else if (pChange > 3 && dealsChange > 2) status = '价涨量增';
  else if (pChange > 3 && dealsChange < -2) status = '价涨量缩';
  else status = '量价波动';

  var verdict = '';
  if (status === '量价平稳' || status === '价跌量缩') verdict = '「震荡磨底,方向待选择」';
  else if (status === '价跌量增') verdict = '「抛压较重,谨慎观望」';
  else if (status === '价涨量增') verdict = '「趋势向好,适度关注」';
  else if (status === '价涨量缩') verdict = '「上涨乏力,注意风险」';
  else verdict = '「量价波动,方向不明」';

  return '近' + N + '年价格变动' + (pChange > 0 ? '+' + pChange : pChange) + '%,' + status + '。' + verdict + '。';
}

// ==================== 评级标签 ====================

/**
 * 匹配度标签
 * @param {number} score
 * @returns {string}
 */
function fiveTag(score) {
  if (score >= 8) return '非常适配';
  if (score >= 6) return '基本适配';
  if (score >= 4) return '基本匹配';
  return '偏差较大';
}

/**
 * 匹配度建议
 * @param {number} score
 * @returns {string}
 */
function fiveTip(score) {
  if (score >= 8) return '长期自住首选。';
  if (score >= 6) return '居住体感较好。';
  if (score >= 4) return '体感可接受。';
  return '不建议长期自住。';
}

// ==================== 喜忌神状态判断 ====================

/**
 * 喜神状态
 * @param {number} val - 五行分值
 * @returns {string}
 */
function xiStatus(val) {
  if (val >= 5) return '旺盛（喜神过旺需注意平衡）';
  if (val >= 4) return '适中';
  if (val >= 2) return '不足';
  return '缺乏';
}

/**
 * 忌神状态
 * @param {number} val - 五行分值
 * @returns {string}
 */
function jiStatus(val) {
  if (val >= 5) return '过旺(不利)';
  if (val >= 4) return '偏旺(需关注)';
  if (val >= 2) return '较弱(影响小)';
  return '不旺(有利)';
}

// ==================== 导出 ====================
module.exports = {
  // 八字分析
  analyzeBazi: analyzeBazi,
  calcBazi: calcBazi,

  // 地理计算
  calcDirection: calcDirection,

  // 五行计算
  computeWx: computeWx,

  // 匹配评分
  matchScore10: matchScore10,
  matchScoreCong: matchScoreCong,

  // 趋势分析
  analyzeTrend: analyzeTrend,

  // 评级
  fiveTag: fiveTag,
  fiveTip: fiveTip,

  // 寒燥分级
  getColdHeatLevel: getColdHeatLevel,

  // 五行二元吉煞
  WX_DUALITY: WX_DUALITY,

  // 工具函数
  parseXiJi: parseXiJi,
  getParkDistMultiplier: getParkDistMultiplier,
  getMetroPenalty: getMetroPenalty,
  getWaterPenalty: getWaterPenalty,
  xiStatus: xiStatus,
  jiStatus: jiStatus,

  // 常量（供外部引用）
  SWX: SWX,
  BWX: BWX,
  STEMS: STEMS,
  BRANCHES: BRANCHES,
  MOUNTAIN_WX: MOUNTAIN_WX,
  MOUNTAIN_24: MOUNTAIN_24,
  WX_RELATION: WX_RELATION,
  FLOOR_WX: FLOOR_WX,
  FLOOR_TIP: FLOOR_TIP,
  BODY_MAP: BODY_MAP,
  EMOTION_MAP: EMOTION_MAP,
  COLD_BODY: COLD_BODY,
  HOT_BODY: HOT_BODY
};