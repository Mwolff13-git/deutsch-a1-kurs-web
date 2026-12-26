// Existing approved course recordings, new bilingual transfer questions.
export const listeningTransfers = {
  "menschen": [
    {
      "id": "menschen-hoertransfer-treffpunkt",
      "transferTitle": [
        "Treffpunkt ändern, Uhrzeit behalten",
        "更改集合地点、保留原时间"
      ],
      "from": [
        "menschen-aenderung-hoeren",
        "grundlagen-volle-stunde"
      ],
      "entry": {
        "type": "listen",
        "skill": "hear",
        "prompt": "Im Kalender steht: 16 Uhr, vor dem Eingang. Hör die neue Nachricht. Was trägst du jetzt in den Kalender ein?",
        "zh": "日历上写着：16 点，在入口外。听新留言。现在该把日历改成什么？",
        "audio": {
          "normal": "medien/lernen/b8a60dbf0cb56882b53425a1dccf2af4776060843950324e2b5a8c5a7fc1a620.wav",
          "slow": "medien/lernen/2c47d2c7be002e07647ea06d25ab2c17342be515865b1b76bc3a1b72452dc8b3.wav"
        },
        "transcript": [
          "Achtung, unser Treffpunkt hat sich geändert. Wir treffen uns wegen des Regens in der Eingangshalle, nicht vor dem Eingang. Die Uhrzeit bleibt gleich."
        ],
        "options": [
          {
            "text": "16 Uhr, in der Eingangshalle.",
            "zh": "16 点，在入口大厅里。"
          },
          {
            "text": "17 Uhr, in der Eingangshalle.",
            "zh": "17 点，在入口大厅里。"
          },
          {
            "text": "16 Uhr, vor dem Eingang.",
            "zh": "16 点，在入口外。"
          }
        ],
        "correct": [
          0
        ],
        "feedback": {
          "de": "„Die Uhrzeit bleibt gleich“: 16 Uhr. Wegen des Regens trefft ihr euch in der Eingangshalle.",
          "zh": "“时间不变”：还是 16 点。因为下雨，集合地点改为入口大厅。"
        }
      },
      "audioSource": [
        "module-freizeit",
        "freizeit-hear"
      ]
    }
  ],
  "unterwegs": [
    {
      "id": "unterwegs-hoertransfer-post",
      "transferTitle": [
        "Dem Weg zur Post folgen",
        "听懂去邮局的路线"
      ],
      "from": [
        "unterwegs-weg-hoeren",
        "unterwegs-richtung-und-ziel"
      ],
      "entry": {
        "type": "listen",
        "skill": "hear",
        "prompt": "Hör die Wegbeschreibung. Wo biegst du ab, und auf welcher Seite liegt danach die Post?",
        "zh": "听路线说明。你在哪里转弯？转弯后邮局在哪一侧？",
        "audio": {
          "normal": "medien/lernen/9cd1ab3a970a4bed2ab36cd095b1a0a182101abf802ad53e6017c455f470d74f.wav",
          "slow": "medien/lernen/2bb5d1abccecdecb75222c2d3e2705af7b76a650e4b55718763bde1a2ed2028d.wav"
        },
        "transcript": [
          "Gehen Sie zuerst geradeaus. An der Ampel gehen Sie links. Die Post ist dann auf der rechten Seite."
        ],
        "options": [
          {
            "text": "An der Ampel links. Die Post liegt links.",
            "zh": "在红绿灯处左转。邮局在左侧。"
          },
          {
            "text": "An der Ampel links. Die Post liegt rechts.",
            "zh": "在红绿灯处左转。邮局在右侧。"
          },
          {
            "text": "An der Ampel rechts. Die Post liegt rechts.",
            "zh": "在红绿灯处右转。邮局在右侧。"
          }
        ],
        "correct": [
          1
        ],
        "feedback": {
          "de": "An der Ampel gehst du links. Die Post siehst du danach rechts. Abbiegen und Zielseite sind zwei verschiedene Angaben.",
          "zh": "在红绿灯处向左转。之后邮局在右边。转弯方向和目的地所在的一侧是两条不同的信息。"
        }
      },
      "audioSource": [
        "module-wege",
        "wege-hear"
      ]
    }
  ],
  "organisation": [
    {
      "id": "organisation-hoertransfer-kalender",
      "transferTitle": [
        "Passt der angebotene Termin?",
        "提议的预约时间合适吗？"
      ],
      "from": [
        "grundlagen-nachmittags",
        "organisation-terminstatus"
      ],
      "entry": {
        "type": "listen",
        "skill": "hear",
        "prompt": "Am Montag hast du von 13 bis 14 Uhr einen Kurs und ab 16 Uhr Arbeit. Hör die Nachricht der Praxis. Welche Antwort passt, wenn du den angebotenen Termin annehmen willst?",
        "zh": "星期一你 13 点到 14 点上课，16 点开始上班。听诊所留言。如果你想接受诊所提议的时间，哪句回复合适？",
        "audio": {
          "normal": "medien/lernen/ddb1cf79e9ea08b830684befa1ff04b1fa893a6f1fe351ed4fe1e44f4fb73836.wav",
          "slow": "medien/lernen/262b5e82585c6c32df170695a4af1a54c59f3ab4b985ea533f03ff5efcac4ae5.wav"
        },
        "transcript": [
          "Praxis am Park, guten Tag. Am Montag ist um zehn Uhr kein Termin mehr frei. Ich kann Ihnen am Montag um drei Uhr nachmittags einen Termin geben."
        ],
        "options": [
          {
            "text": "Montag um 10 Uhr passt mir.",
            "zh": "周一 10 点我方便。"
          },
          {
            "text": "Montag um 13 Uhr passt mir.",
            "zh": "周一 13 点我方便。"
          },
          {
            "text": "Montag um 15 Uhr passt mir.",
            "zh": "周一 15 点我方便。"
          }
        ],
        "correct": [
          2
        ],
        "feedback": {
          "de": "Die Praxis bietet drei Uhr nachmittags an: 15 Uhr. Dein Kurs ist dann zu Ende, und deine Arbeit beginnt erst um 16 Uhr.",
          "zh": "诊所提议下午三点，也就是 15 点。那时课程已经结束，工作要到 16 点才开始。"
        }
      },
      "audioSource": [
        "module-termine",
        "module-termin-alltag-m02"
      ]
    }
  ]
};
