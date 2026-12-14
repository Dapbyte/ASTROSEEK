// Auto-generated from evaluation/queries.csv and evaluation/qrels.csv
export type RelevanceGrade = 0 | 1 | 2;

export interface BenchmarkQueryItem {
  queryId: string;
  query: string;
}

export interface QrelsEntry {
  queryId: string;
  query: string;
  judgments: Record<string, RelevanceGrade>;
}

export const BENCHMARK_QUERIES: BenchmarkQueryItem[] = [
  {
    "queryId": "Q001",
    "query": "spiral galaxy"
  },
  {
    "queryId": "Q002",
    "query": "barred spiral galaxy"
  },
  {
    "queryId": "Q003",
    "query": "colliding galaxies"
  },
  {
    "queryId": "Q004",
    "query": "emission nebula"
  },
  {
    "queryId": "Q005",
    "query": "planetary nebula"
  },
  {
    "queryId": "Q006",
    "query": "dark nebula dust clouds"
  },
  {
    "queryId": "Q007",
    "query": "globular star cluster"
  },
  {
    "queryId": "Q008",
    "query": "open star cluster"
  },
  {
    "queryId": "Q009",
    "query": "supernova remnant"
  },
  {
    "queryId": "Q010",
    "query": "Orion Nebula"
  },
  {
    "queryId": "Q011",
    "query": "Carina Nebula"
  },
  {
    "queryId": "Q012",
    "query": "Crab Nebula"
  },
  {
    "queryId": "Q013",
    "query": "Messier 87 black hole"
  },
  {
    "queryId": "Q014",
    "query": "Sagittarius A* Galactic Centre"
  },
  {
    "queryId": "Q015",
    "query": "protoplanetary disc planet formation"
  },
  {
    "queryId": "Q016",
    "query": "exoplanet direct imaging"
  },
  {
    "queryId": "Q017",
    "query": "comet tail solar system"
  },
  {
    "queryId": "Q018",
    "query": "Very Large Telescope at Paranal"
  },
  {
    "queryId": "Q019",
    "query": "ALMA radio antennas desert"
  },
  {
    "queryId": "Q020",
    "query": "La Silla Observatory night sky"
  },
  {
    "queryId": "Q021",
    "query": "Milky Way over telescope dome"
  },
  {
    "queryId": "Q022",
    "query": "gravitational lensing arc"
  },
  {
    "queryId": "Q023",
    "query": "active galactic nucleus relativistic jet"
  },
  {
    "queryId": "Q024",
    "query": "Tarantula Nebula"
  },
  {
    "queryId": "Q025",
    "query": "star-forming region pillars of gas"
  }
];

export const QRELS_BY_QUERY: Record<string, QrelsEntry> = {
  "spiral galaxy": {
    "queryId": "Q001",
    "query": "spiral galaxy",
    "judgments": {
      "eso0128d": 1,
      "eso0914b": 2,
      "eso0221a": 2,
      "eso0525b": 2,
      "eso1315a": 2,
      "potw1204a": 2,
      "eso0527a": 2,
      "eso1129a": 2,
      "eso1231a": 2,
      "eso1107a": 2,
      "potw1312a": 2,
      "potw1806a": 1,
      "eso0209h": 2,
      "eso9845d": 2,
      "eso9921a": 2,
      "ngc3627-muse-cc": 2,
      "ngc4254-muse-ha": 2,
      "eso9845e": 2
    }
  },
  "barred spiral galaxy": {
    "queryId": "Q002",
    "query": "barred spiral galaxy",
    "judgments": {
      "eso1038a": 2,
      "potw1204a": 2,
      "potw1037a": 2,
      "eso1038b": 2,
      "eso1720a": 2,
      "potw2034a": 2,
      "eso9931f": 0,
      "eso9931d": 0,
      "eso9931e": 0,
      "eso1042g": 1,
      "potw1312a": 2,
      "eso1315a": 1,
      "eso0716a": 2,
      "potw1806a": 0,
      "potw1212a": 2,
      "potw2444c": 2,
      "potw2020a": 1,
      "eso1231a": 2,
      "eso0739a": 1
    }
  },
  "colliding galaxies": {
    "queryId": "Q003",
    "query": "colliding galaxies",
    "judgments": {
      "eso9834b": 2,
      "eso9834a": 1,
      "eso1137c": 2,
      "eso1137d": 2,
      "eso1137a": 2,
      "potw1140a": 2,
      "eso1203b": 2,
      "potw2209a": 0,
      "eso1644b": 0,
      "eso1401a": 0,
      "eso0413a": 2,
      "eso0209a": 2,
      "potw1332a": 1,
      "eso1725a": 1,
      "potw1821a": 2,
      "potw2020a": 2,
      "potw2204a": 2,
      "eso1115a": 1,
      "potw1048a": 2
    }
  },
  "emission nebula": {
    "queryId": "Q004",
    "query": "emission nebula",
    "judgments": {
      "perez-ngc6188": 2,
      "uhd_img0013_babak_cc": 1,
      "eso9948g": 1,
      "eso0004b": 1,
      "eso1510a": 2,
      "uhd_img2503p_bt_cc": 1,
      "potw2450a": 2,
      "potw1847a": 2,
      "eso0104d": 1,
      "eso9805a": 2,
      "potw1015a": 2,
      "eso2503b": 2,
      "eso1340a": 2,
      "eso1145a": 2,
      "potw2623a": 2,
      "eso0840a": 2,
      "eso2115a": 0,
      "eso0936a": 2,
      "eso1003b": 2
    }
  },
  "planetary nebula": {
    "queryId": "Q005",
    "query": "planetary nebula",
    "judgments": {
      "eso1244d": 1,
      "eso2012a": 2,
      "eso1532c": 1,
      "eso1724j": 2,
      "eso1532a": 2,
      "eso1724c": 2,
      "eso1317a": 2,
      "eso1731a": 2,
      "eso1244c": 1,
      "eso1902b": 1,
      "potw1523a": 0,
      "potw1242a": 2,
      "potw2316a": 0,
      "potw2316b": 0,
      "ngc6781-potw": 2,
      "eso2511a": 0,
      "potw1131a": 2,
      "eso1724a": 2
    }
  },
  "dark nebula dust clouds": {
    "queryId": "Q006",
    "query": "dark nebula dust clouds",
    "judgments": {
      "eso2416a": 2,
      "potw2639a": 1,
      "eso1304a": 2,
      "eso0736c": 2,
      "eso1913a": 2,
      "eso1705b": 1,
      "eso1701b": 1,
      "potw2141a": 1,
      "eso2416b": 2,
      "eso1639g": 2,
      "eso2307g": 2,
      "eso2307h": 2,
      "potw1518a": 2,
      "eso1501a": 2,
      "potw1818a": 2,
      "eso0142d": 2,
      "eso1804a": 2,
      "eso0142c": 2,
      "eso2503b": 2,
      "eso2307i": 2
    }
  },
  "globular star cluster": {
    "queryId": "Q007",
    "query": "globular star cluster",
    "judgments": {
      "eso1323a": 2,
      "eso1220a": 2,
      "eso1802b": 2,
      "eso1243a": 2,
      "eso1243d": 2,
      "eso1235a": 2,
      "eso1235c": 2,
      "eso1824d": 2,
      "eso1428a": 2,
      "eso0107a": 2,
      "eso9946b": 1,
      "m55-3point6-m_copy": 2,
      "eso0945a": 2,
      "eso1023c": 2,
      "eso0620a": 2,
      "eso1252a": 2
    }
  },
  "open star cluster": {
    "queryId": "Q008",
    "query": "open star cluster",
    "judgments": {
      "eso1316a": 2,
      "eso1441a": 2,
      "eso0544b": 2,
      "ngc2081-cc": 2,
      "eso0947a": 2,
      "eso1406a": 2,
      "eso1534a": 2,
      "eso1326a": 2,
      "eso1628a": 2,
      "jewel-box": 2,
      "potw1341a": 2,
      "eso9946b": 2,
      "eso1422a": 2,
      "eso1034c": 2,
      "eso0940a": 2,
      "eso1347a": 2,
      "eso0510a": 2
    }
  },
  "supernova remnant": {
    "queryId": "Q009",
    "query": "supernova remnant",
    "judgments": {
      "eso2214b": 2,
      "velasnrlasilla": 2,
      "eso2214a": 2,
      "eso1308b": 2,
      "eso2511b": 2,
      "potw2426a": 2,
      "vela-snr-schmidtourcomp": 2,
      "ngc2060-cc": 2,
      "eso9914a": 1,
      "potw2347a": 2,
      "eso0923a": 2,
      "eso2012a": 0,
      "potw2429a": 0,
      "potw2322a": 2,
      "potw1831a": 1,
      "eso1810b": 2
    }
  },
  "orion nebula": {
    "queryId": "Q010",
    "query": "Orion Nebula",
    "judgments": {
      "orion-hawk-i": 2,
      "eso0104b": 2,
      "eso1625a": 2,
      "eso1723a": 2,
      "eso1625b": 2,
      "eso1006d": 2,
      "eso0104a": 2,
      "eso1321a": 2,
      "eso0949k": 1,
      "uhd_babak_0474": 1,
      "potw1016a": 0,
      "eso2307f": 0,
      "eso0840a": 0,
      "potw1919a": 1,
      "eso0736c": 0,
      "eso2115a": 0,
      "eso0031a": 0,
      "eso2307i": 0,
      "eso1006a": 2
    }
  },
  "carina nebula": {
    "queryId": "Q011",
    "query": "Carina Nebula",
    "judgments": {
      "poustni_ruze-cc": 1,
      "eso0947b": 2,
      "chajnantor-duranbarreiro": 1,
      "eso1639a": 2,
      "eso1639c": 2,
      "eso1639d": 2,
      "eso1639e": 2,
      "eso1828b": 2,
      "eso1828a": 2,
      "eso1250a": 2,
      "eso1518e": 0,
      "eso1145a": 2,
      "potw1015a": 0,
      "eso0905a": 2,
      "perez-ngc6188": 0,
      "eso1639h": 2,
      "eso0216a": 0,
      "eso1535a": 0
    }
  },
  "crab nebula": {
    "queryId": "Q012",
    "query": "Crab Nebula",
    "judgments": {
      "eso9532a": 2,
      "ann21010b": 2,
      "ann21010d": 2,
      "eso8901a": 0,
      "eso0004b": 2,
      "eso9948g": 2,
      "potw1523a": 2,
      "eso9948h": 1,
      "eso9948f": 2,
      "eso1621a": 0,
      "eso0613a": 0,
      "eso0643b": 0,
      "potw1850b": 0,
      "eso1537a": 0,
      "eso1145a": 0,
      "eso0840a": 0
    }
  },
  "messier 87 black hole": {
    "queryId": "Q013",
    "query": "Messier 87 black hole",
    "judgments": {
      "eso1907c": 1,
      "eso2105a": 2,
      "eso2305b": 1,
      "eso2305a": 2,
      "eso1907b": 1,
      "eso1907a": 2,
      "eso1907t": 2,
      "eso2208-eht-mwd": 2,
      "eso1525a": 1,
      "eso1525b": 0,
      "eso2513d": 0,
      "eso1605a": 0,
      "eso2117a": 0,
      "eso1344a": 0,
      "potw1935a": 0,
      "20171102_whya": 0,
      "eso1121a": 0,
      "eso2302c": 0,
      "eso1037a": 0,
      "eso2507c": 0
    }
  },
  "sagittarius a* galactic centre": {
    "queryId": "Q014",
    "query": "Sagittarius A* Galactic Centre",
    "judgments": {
      "galactic_center_hi": 2,
      "vlt_backlighting-cc": 1,
      "eso0226a": 2,
      "potw2407a": 1,
      "eso0924a": 1,
      "potw1047a": 2,
      "IMG_6733-CC": 0,
      "eso2208-eht-mwc": 2,
      "eso0949f": 2,
      "eso0949b": 2,
      "eso1341a": 0,
      "eso2512a": 0,
      "ann21010c": 0,
      "eso1518e": 0,
      "potw1518a": 0,
      "eso1303c": 0,
      "eso2418b": 2,
      "milky-way": 0,
      "eso1636a": 2
    }
  },
  "protoplanetary disc planet formation": {
    "queryId": "Q015",
    "query": "protoplanetary disc planet formation",
    "judgments": {
      "eso1436f": 1,
      "potw1640a": 2,
      "potw1809a": 2,
      "eso1604b": 2,
      "eso1604a": 2,
      "eso0827a": 1,
      "eso1611a": 2,
      "eso8701a": 2,
      "eso1513a": 1,
      "eso1436a": 2,
      "potw1714a": 2,
      "eso1735a": 1,
      "eso2513d": 2,
      "potw1742a": 2,
      "eso0942a": 1,
      "eso1821a": 2,
      "potw1652a": 2,
      "eso1549b": 1
    }
  },
  "exoplanet direct imaging": {
    "queryId": "Q016",
    "query": "exoplanet direct imaging",
    "judgments": {
      "eso1905a": 2,
      "potw1624a": 2,
      "potw2338a": 2,
      "potw2338b": 2,
      "potw1846a": 2,
      "eso1435a": 0,
      "eso1324a": 2,
      "potw2308a": 2,
      "wings-science_422": 0,
      "eso1829a": 0,
      "eso0408b": 0,
      "eso0541a": 0,
      "eso0515a": 2,
      "eso0137h": 0,
      "ann1037c": 2,
      "eso2609a": 2,
      "potw1827a": 1,
      "eso0428a": 2,
      "eso0515d": 2
    }
  },
  "comet tail solar system": {
    "queryId": "Q017",
    "query": "comet tail solar system",
    "judgments": {
      "eso9516a": 2,
      "phot-mar14-hbs-2": 2,
      "potw2028a": 2,
      "IMG_1798-CC": 2,
      "potw2028b": 2,
      "048A0433-CC": 2,
      "eso9514a": 2,
      "eso9004a": 2,
      "eso0707d": 2,
      "potw2443a": 2,
      "eso9624a": 1,
      "eso2608a": 1,
      "eso2114g": 0,
      "eso2315a": 0,
      "millour-03-cc": 0,
      "eso0120c": 0,
      "D5D1307-CC-2": 2,
      "eso9923d": 0
    }
  },
  "very large telescope at paranal": {
    "queryId": "Q018",
    "query": "Very Large Telescope at Paranal",
    "judgments": {
      "p5145148-cc": 2,
      "pc311290-proc-cc": 2,
      "img_6664-cc": 2,
      "uhd_beletsky_0874-cc": 2,
      "paranal_10-nov1999": 2,
      "kamphues08D31034": 2,
      "dr_d_dirk-cc": 2,
      "paranal_11-nov1999": 2,
      "paranal-sunrise": 2,
      "jml_pna_eso_03-cc": 2,
      "dsc2356-cc": 2,
      "vlt_atudorica034-cc": 2,
      "mmb-area-pan1": 1,
      "beletsky-paranal-27-cc": 2,
      "vlt_atudorica024-cc": 2,
      "eso9951a": 2,
      "potw1249b": 2,
      "cb-outside-day-pan": 1,
      "beletsky_lasilla_14": 0,
      "creatinganewstar": 2
    }
  },
  "alma radio antennas desert": {
    "queryId": "Q019",
    "query": "ALMA radio antennas desert",
    "judgments": {
      "dsc0326_ir-cc": 2,
      "img_1526": 2,
      "img_2893": 2,
      "nik4830-cc": 2,
      "aca_3115": 2,
      "potw2452a": 2,
      "alma-sstanghe-3": 1,
      "alma-sstanghe-4": 1,
      "alma-sstanghe-5": 1,
      "alma-osf-hh_1158-cc": 2,
      "ann23013d": 2,
      "ann23013e": 2,
      "img_1786": 2,
      "lso-sest2": 0,
      "img_1413": 2,
      "eso0306c": 1,
      "2012_antenna_0068": 2,
      "alma-drone-5": 2,
      "potw1110a": 2,
      "eso2208-eht-mwf": 1
    }
  },
  "la silla observatory night sky": {
    "queryId": "Q020",
    "query": "La Silla Observatory night sky",
    "judgments": {
      "MW_36_LaSilla_bardon18-CC": 2,
      "dave-jones-14": 2,
      "uhd_img_2565p-cc": 2,
      "perez_mw-mc": 2,
      "DSC00534-CC": 1,
      "150121-22_lasilla_360-cc": 2,
      "beletsky_lasilla_05": 2,
      "150121-22-lasilla-360-cc-fd": 2,
      "150121-22-lasilla-360-cc": 2,
      "150119cesta_airglow": 2,
      "uhd_yuri_cloudsntt_cc": 1,
      "malin-poss_9250": 0,
      "beletsky-paranal-27-cc": 0,
      "potw2346a": 2,
      "uhd_img_4275_cc": 2,
      "2016-04-13-la-silla-mw-dawn-eq-eq-cc-extended": 1,
      "beletsky_paranal_16f": 0,
      "prueba_hist": 2,
      "beletsky_lasilla_07": 2,
      "allsky-6064": 0
    }
  },
  "milky way over telescope dome": {
    "queryId": "Q021",
    "query": "Milky Way over telescope dome",
    "judgments": {
      "dave-jones-12": 2,
      "eso1204b": 2,
      "beletsky_lasilla_06": 2,
      "beletsky_lasilla_02": 2,
      "jml_pna_eso_16-cc": 2,
      "potw1512a": 2,
      "eso0429a": 2,
      "eso1241c": 2,
      "potw1744a": 2,
      "danish15-cc": 2,
      "uhd_img_4275_cc": 1,
      "2016_04_06_VISTA_night_Pano-fd_CC": 2,
      "trappist_6801_mod": 2,
      "uhd_img_5191_cc": 1,
      "pao_4386-cc": 1,
      "allsky-6055": 1,
      "150119_3p6_airglow": 2,
      "img_10150-cc": 2,
      "mg-2486-cc": 1
    }
  },
  "gravitational lensing arc": {
    "queryId": "Q022",
    "query": "gravitational lensing arc",
    "judgments": {
      "eso9856d": 2,
      "eso0847a": 2,
      "eso9857c": 2,
      "potw1752a": 2,
      "potw1752b": 2,
      "potw1540a": 1,
      "eso9719a": 2,
      "eso1727b": 2,
      "eso1012c": 2,
      "eso1815b": 2,
      "eso2007a": 0,
      "eso2408a": 0,
      "eso1032a": 0,
      "eso1332b": 0,
      "eso2006a": 0,
      "potw1621a": 0,
      "eso2208-eht-mwe": 0,
      "2017_08_21_ZS_Plakatova_Mozaika_Wide-CC": 0,
      "eso1522c": 2,
      "potw2429a": 1
    }
  },
  "active galactic nucleus relativistic jet": {
    "queryId": "Q023",
    "query": "active galactic nucleus relativistic jet",
    "judgments": {
      "eso2203d": 2,
      "eso2203b": 2,
      "eso0319a": 2,
      "eso1907m": 2,
      "eso2203a": 2,
      "eso1907c": 2,
      "eso0534a": 2,
      "eso9622a": 0,
      "eso9627a": 0,
      "eso9627b": 0,
      "eso0943f": 0,
      "ann21010c": 0,
      "eso0943g": 0,
      "eso0943e": 0,
      "eso1818a": 0,
      "eso1725a": 1,
      "eso2312d": 0,
      "eso0417g": 0,
      "potw2108a": 0,
      "eso1836a": 2
    }
  },
  "tarantula nebula": {
    "queryId": "Q024",
    "query": "Tarantula Nebula",
    "judgments": {
      "eso1816d": 2,
      "eso1816a": 2,
      "eso2209b": 2,
      "eso0216b": 2,
      "eso1023a": 2,
      "eso0613d": 2,
      "eso0613a": 2,
      "eso0216c": 1,
      "ann18006b": 2,
      "eso0005a": 2,
      "eso0650a": 2,
      "eso1145a": 0,
      "ann18006a": 2,
      "eso0216a": 2,
      "tarantula": 2,
      "eso1117a": 1
    }
  },
  "star-forming region pillars of gas": {
    "queryId": "Q025",
    "query": "star-forming region pillars of gas",
    "judgments": {
      "eso1518c": 2,
      "eso1639b": 2,
      "eso0613d": 2,
      "eso0926a": 2,
      "eso1639a": 2,
      "eso1639c": 2,
      "eso1639d": 2,
      "eso1639e": 2,
      "eso0142b": 2,
      "eso2001b": 1,
      "eso1014b": 1,
      "eso1219a": 1,
      "eso1403c": 1,
      "eso1321a": 1,
      "eso0613c": 1,
      "eso1145a": 1,
      "eso1340a": 2,
      "eso1341a": 1,
      "eso2209a": 2,
      "eso1616a": 1
    }
  }
};
