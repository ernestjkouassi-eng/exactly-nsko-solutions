// Saved example runs: the original project's measure_change, run unchanged, sealed and offline, on Copernicus
// Sentinel-2 L2A images (2023). Contains modified Copernicus Sentinel data 2023. Regenerate with run/export_to_app.py.
window.NSKO_LAND = {
 "questions": [
  {
   "id": "conselice",
   "ask": "Did Conselice flood in May 2023?",
   "place": "Conselice, Emilia-Romagna, Italy",
   "box": "5 km square over the north of the town and the fields beyond it",
   "answer": "yes",
   "why": "New water covers 50% of the box. The rule: 5% or more means yes. The ground was seen clearly only once after the event, so a person should check.",
   "specs": [
    [
     "New water",
     "50%"
    ],
    [
     "Water before",
     "0.3%"
    ],
    [
     "Seen clearly",
     "98%"
    ],
    [
     "Pictures used",
     "8 before, 1 after"
    ]
   ],
   "before": {
    "img": "data/conselice_before.webp",
    "tag": "Before \u00b7 24 Mar to 13 May"
   },
   "after": {
    "img": "data/conselice_after.webp",
    "tag": "After \u00b7 23 May 2023"
   },
   "map": {
    "img": "data/conselice_map.png",
    "kind": "new",
    "legend": "New water"
   },
   "run": {
    "rule": "new water = 0.5060 - 0.0034 = 0.5026, which is at least the threshold 0.05",
    "reason": null,
    "steps": [
     "snow test: coldest daily mean air temperature in the month before and during the after period unknown -> snow possible, snow pixels set aside",
     "images: before 2023-03-24..2023-05-13: 8, of which 2 mostly clear; after 2023-05-20..2023-05-26: 1, of which 1 mostly clear (mostly clear: at least 80% of the area cloud-free)",
     "pixel by pixel: 98% of the ground was seen cloud-free at least twice before and at least once after (at least 50 % is needed)",
     "measured: status ok; rule: new water = 0.5060 - 0.0034 = 0.5026, which is at least the threshold 0.05 -> yes",
     "caution: thin evidence after the event: 100% of the measured ground was seen cloud-free only once, so thin cloud or haze missed by the cloud mask could hide a change or fake one"
    ],
    "seconds": 37.2,
    "water_detector": "U-Net trained on Sen1Floods11 in Level-2A (milestone B1)",
    "cloud_detector": "ESA scene classification (SCL)",
    "before_period": [
     "2023-03-24",
     "2023-05-13"
    ],
    "after_period": [
     "2023-05-20",
     "2023-05-26"
    ]
   }
  },
  {
   "id": "medicina",
   "ask": "Did Medicina flood in May 2023?",
   "place": "Medicina, Emilia-Romagna, Italy",
   "box": "5 km square centred on the town",
   "answer": "no",
   "why": "New water covers under 0.1% of the box. That is under the 5% rule, so no. The ground was seen clearly only once after the event, so a person should check.",
   "specs": [
    [
     "New water",
     "under 0.1%"
    ],
    [
     "Water before",
     "0.1%"
    ],
    [
     "Seen clearly",
     "100%"
    ],
    [
     "Pictures used",
     "8 before, 1 after"
    ]
   ],
   "before": {
    "img": "data/medicina_before.webp",
    "tag": "Before \u00b7 24 Mar to 13 May"
   },
   "after": {
    "img": "data/medicina_after.webp",
    "tag": "After \u00b7 23 May 2023"
   },
   "map": {
    "img": "data/medicina_map.png",
    "kind": "new",
    "legend": "New water"
   },
   "run": {
    "rule": "new water = 0.0009 - 0.0010 = -0.0001, which is below the threshold 0.05",
    "reason": null,
    "steps": [
     "snow test: coldest daily mean air temperature in the month before and during the after period unknown -> snow possible, snow pixels set aside",
     "images: before 2023-03-24..2023-05-13: 8, of which 2 mostly clear; after 2023-05-20..2023-05-26: 1, of which 1 mostly clear (mostly clear: at least 80% of the area cloud-free)",
     "pixel by pixel: 100% of the ground was seen cloud-free at least twice before and at least once after (at least 50 % is needed)",
     "measured: status ok; rule: new water = 0.0009 - 0.0010 = -0.0001, which is below the threshold 0.05 -> no",
     "caution: thin evidence after the event: 100% of the measured ground was seen cloud-free only once, so thin cloud or haze missed by the cloud mask could hide a change or fake one"
    ],
    "seconds": 36.8,
    "water_detector": "U-Net trained on Sen1Floods11 in Level-2A (milestone B1)",
    "cloud_detector": "ESA scene classification (SCL)",
    "before_period": [
     "2023-03-24",
     "2023-05-13"
    ],
    "after_period": [
     "2023-05-20",
     "2023-05-26"
    ]
   }
  },
  {
   "id": "conselice-cloud",
   "ask": "Did Conselice flood between 7 and 13 May 2023?",
   "place": "Conselice, Emilia-Romagna, Italy",
   "box": "5 km square over the north of the town and the fields beyond it",
   "answer": "cannot_tell",
   "why": "Clouds hid too much. Only 14% of the box was seen clearly enough; the rule needs 50%.",
   "specs": [
    [
     "Seen clearly",
     "14%"
    ],
    [
     "Needed",
     "50%"
    ],
    [
     "Pictures used",
     "4 before, 2 after"
    ],
    [
     "Box",
     "5 \u00d7 5 km"
    ]
   ],
   "before": {
    "img": "data/conselice-cloud_before.webp",
    "tag": "Before \u00b7 1 Apr to 30 Apr"
   },
   "after": {
    "img": "data/conselice-cloud_after.webp",
    "tag": "After \u00b7 13 May 2023"
   },
   "map": {
    "img": "data/conselice-cloud_map.png",
    "kind": "cloud",
    "legend": "Hidden by cloud (86%)"
   },
   "run": {
    "rule": "too few clear images (only 14% of pixels have >= 2 clear observations before and >= 1 after (need 50%))",
    "reason": "too few clear images (only 14% of pixels have >= 2 clear observations before and >= 1 after (need 50%))",
    "steps": [
     "snow test: coldest daily mean air temperature in the month before and during the after period unknown -> snow possible, snow pixels set aside",
     "images: before 2023-04-01..2023-04-30: 4, of which 2 mostly clear; after 2023-05-07..2023-05-13: 2, of which 0 mostly clear (mostly clear: at least 80% of the area cloud-free)",
     "pixel by pixel: 14% of the ground was seen cloud-free at least twice before and at least once after (at least 50 % is needed)",
     "measured: status insufficient_data; rule: too few clear images (only 14% of pixels have >= 2 clear observations before and >= 1 after (need 50%)) -> cannot_tell"
    ],
    "seconds": 18.6,
    "water_detector": "U-Net trained on Sen1Floods11 in Level-2A (milestone B1)",
    "cloud_detector": "ESA scene classification (SCL)",
    "before_period": [
     "2023-04-01",
     "2023-04-30"
    ],
    "after_period": [
     "2023-05-07",
     "2023-05-13"
    ]
   }
  }
 ]
};
