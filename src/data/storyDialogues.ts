import { CharacterId } from '../characters/types';

export interface DialogueLine {
  speakerId: CharacterId | 'director';
  speakerName: string;
  speakerTitle: string;
  side: 'left' | 'right';
  accentColor: number;
  text: string;
}

export interface TacticalChatterSpec {
  speakerId: CharacterId;
  text: string;
}

function pairKey(a: CharacterId, b: CharacterId): string {
  return [a, b].sort().join('+');
}

export function getStage1OpeningDialogue(lead: CharacterId, sub: CharacterId): DialogueLine[] {
  const pk = pairKey(lead, sub);
  if (pk === 'chisa+huohua') {
    return [
      {
        speakerId: 'chisa',
        speakerName: '千咲',
        speakerTitle: '湮滅裁斷 · 曇切',
        side: 'left',
        accentColor: 0xe11d48,
        text: '玄方城的雲海裡纏滿了異界噪音紅弦……別靠太近，我把這些失控機傀的命弦一併剪斷。',
      },
      {
        speakerId: 'huohua',
        speakerName: '火花',
        speakerTitle: '歡愉主播 · 火星花',
        side: 'right',
        accentColor: 0xfb7185,
        text: '哇喔～水手服配超巨型電鋸剪刀！家人們快截圖，這波跨界聯動流量直接拉滿啦！',
      },
      {
        speakerId: 'chisa',
        speakerName: '千咲',
        speakerTitle: '湮滅裁斷 · 曇切',
        side: 'left',
        accentColor: 0xe11d48,
        text: '……隨你拍吧。等我用紅弦把它們拉成一團，你的煙火光束別打偏就行。',
      },
    ];
  }
  if (pk === 'chisa+qingxiao') {
    return [
      {
        speakerId: 'qingxiao',
        speakerName: '清宵',
        speakerTitle: '夢州劍仙 · 雲琅',
        side: 'left',
        accentColor: 0x38f2d1,
        text: '天工部的護城戰傀被未知裂隙侵蝕了。千咲，地面重盾的死線就交由你的曇切破開。',
      },
      {
        speakerId: 'chisa',
        speakerName: '千咲',
        speakerTitle: '湮滅裁斷 · 曇切',
        side: 'right',
        accentColor: 0xe11d48,
        text: '已經看見它們身上的崩毀之弦了。地面我來絞碎，高空盤旋的巡宵槍衛就拜託你的飛劍。',
      },
    ];
  }
  // Default: qingxiao + huohua
  return [
    {
      speakerId: 'qingxiao',
      speakerName: '清宵',
      speakerTitle: '夢州劍仙 · 雲琅',
      side: 'left',
      accentColor: 0x38f2d1,
      text: '玄方城外廓的機傀群受到星軌異變干擾暴走了……異界來的旅人，退到我劍陣後方。',
    },
    {
      speakerId: 'huohua',
      speakerName: '火花',
      speakerTitle: '歡愉主播 · 火星花',
      side: 'right',
      accentColor: 0xfb7185,
      text: '退後怎麼拍得到特寫呀？放心啦劍仙姐姐，直播間刷滿火箭的時候，我的煙火可是很炸的哦～',
    },
    {
      speakerId: 'qingxiao',
      speakerName: '清宵',
      speakerTitle: '夢州劍仙 · 雲琅',
      side: 'left',
      accentColor: 0x38f2d1,
      text: '既如此，琴劍共鳴開路——莫讓那些機關近身！',
    },
  ];
}

export function getStage1BossDialogue(
  lead: CharacterId,
  sub: CharacterId,
  isMutatedBRoute: boolean
): DialogueLine[] {
  const pk = pairKey(lead, sub);
  if (isMutatedBRoute) {
    return [
      {
        speakerId: lead,
        speakerName: lead === 'chisa' ? '千咲' : lead === 'huohua' ? '火花' : '清宵',
        speakerTitle: 'B線 · 夢樞劫炎裂隙',
        side: 'left',
        accentColor: 0xff7a3d,
        text:
          lead === 'huohua'
            ? '警報警報！這尊大鐵塊全身燒起來啦——但打贏可是有 1.5 倍特別打賞哦！'
            : '劫炎裂隙把天傀劫煞的核心燒到失控了……小心它延遲出手的第四刀紅光斬！',
      },
      {
        speakerId: sub,
        speakerName: sub === 'chisa' ? '千咲' : sub === 'huohua' ? '火花' : '清宵',
        speakerTitle: '雙界協奏待命',
        side: 'right',
        accentColor: sub === 'chisa' ? 0xe11d48 : sub === 'huohua' ? 0xfb7185 : 0x38f2d1,
        text:
          sub === 'chisa'
            ? '越是狂暴的構造，命弦繃得越緊。抓準金光破綻彈刀，一口氣剪斷它的核心！'
            : sub === 'huohua'
              ? '收到～等你彈刀破防的瞬間，切我出來給它一記超大號兔頭驚喜盒！'
              : '嗯，看準金光閃現正面彈刀破韌，我們雙人輪切一舉定勝負！',
      },
    ];
  }

  if (pk === 'chisa+huohua') {
    return [
      {
        speakerId: 'chisa',
        speakerName: '千咲',
        speakerTitle: '解弦視界鎖定',
        side: 'left',
        accentColor: 0xe11d48,
        text: '匣林苑中樞首領「天傀劫煞」……全身纏著高密度金鐵命弦，硬碰硬可討不到便宜。',
      },
      {
        speakerId: 'huohua',
        speakerName: '火花',
        speakerTitle: '壓軸好戲開場',
        side: 'right',
        accentColor: 0xfb7185,
        text: '那就先用你的虛無絞痕撬開它的外殼，壓軸煙火秀交給火花大人收尾！',
      },
    ];
  }

  return [
    {
      speakerId: lead,
      speakerName: lead === 'qingxiao' ? '清宵' : lead === 'chisa' ? '千咲' : '火花',
      speakerTitle: '匣林苑 · 壓軸決戰',
      side: 'left',
      accentColor: lead === 'qingxiao' ? 0x38f2d1 : lead === 'chisa' ? 0xe11d48 : 0xfb7185,
      text:
        lead === 'qingxiao'
          ? '是匣林苑鎮守「天傀劫煞」！留意它的三連紅光快斬，金光閃現時可正面彈刀破其架勢！'
          : '鎮守首領現身了！盯緊它的紅白攻擊預警，彈刀或極限閃避反擊！',
    },
    {
      speakerId: sub,
      speakerName: sub === 'huohua' ? '火花' : sub === 'chisa' ? '千咲' : '清宵',
      speakerTitle: '跨界連攜就緒',
      side: 'right',
      accentColor: sub === 'huohua' ? 0xfb7185 : sub === 'chisa' ? 0xe11d48 : 0x38f2d1,
      text:
        sub === 'huohua'
          ? '鏡頭對準囉！破韌倒地的時候記得切我上場放煙火清場呀～'
          : sub === 'chisa'
            ? '隨時可以切我進場掛「虛無絞痕」削它護甲。上吧！'
            : '我的雲琅劍氣已蓄勢待發，破綻一露便切我凌霄追擊！',
    },
  ];
}

export function getTacticalChatter(
  event: 'route_gate' | 'route_b_enter' | 'defend_start' | 'defend_clear',
  standbyId: CharacterId
): TacticalChatterSpec {
  const lines: Record<typeof event, Record<CharacterId, string>> = {
    route_gate: {
      qingxiao: '前方分歧：左門通往匣林苑正道，右門夢樞裂隙凶險但回報豐厚。',
      huohua: '哇！左邊穩穩過關、右邊是 1.5 倍獎勵的隱藏刺激路線，直播間投票選右邊！',
      chisa: '右側裂隙傳來劇烈的崩毀弦音……想拿 1.5 倍報酬的話，就走右邊吧。',
    },
    route_b_enter: {
      qingxiao: '天空染上劫炎了……機傀攻勢會更急促，穩住呼吸迎戰！',
      huohua: '夕陽紅濾鏡自動開好啦～氣氛燃起來囉，小心別被紅刃砍到！',
      chisa: '黃昏異變領域……正好，我的圓盤鋸已經開始發燙了。',
    },
    defend_start: {
      qingxiao: '敵群正撲向「天工陣眼」！守住三十秒，莫讓結算加乘失效！',
      huohua: '它們在偷拆舞台發電機啦！撐住 30 秒別讓陣眼爆掉哦！',
      chisa: '目標是中央陣眼嗎……用聚怪把它們全扯離陣眼周圍！',
    },
    defend_clear: {
      qingxiao: '陣眼完好無損，漂亮的配合。準備迎接最後的異變首領！',
      huohua: '好耶！陣眼保住了，1.5 倍大紅包穩穩入袋～',
      chisa: '雜音清理完畢，最後一條主命弦就在前面了。',
    },
  };
  return {
    speakerId: standbyId,
    text: lines[event][standbyId],
  };
}

export function getRelayLoungeToast(lead: CharacterId, sub: CharacterId): string {
  const pk = pairKey(lead, sub);
  if (pk === 'chisa+huohua') {
    return '🥂 茶歇碎語｜火花：「千咲醬笑一個嘛～乾杯！」 · 千咲：「……汽水太甜了，但還不討厭。」';
  }
  if (pk === 'chisa+qingxiao') {
    return '🍵 茶歇碎語｜清宵：「夢州雲霧清茶可平息湮滅躁動。」 · 千咲：「謝了，刀刃與心弦都安靜下來了。」';
  }
  return '🍹 茶歇碎語｜清宵：「這跳跳蘇打竟會在舌尖炸響……」 · 火花：「嘿嘿，這才叫星穹歡愉特調嘛！」';
}
