/* eslint-disable no-console */
const fs = require('fs');
const path = require('path');
const { expandPrecinctNameAbbreviations } = require('../js/atlas-display.js');

function toTitleCaseName(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return '';
  return s.replace(/\b([a-z])/g, (m, c) => c.toUpperCase());
}

function splitGluedDirectionSuffix(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  // Keep true compass compounds intact.
  if (/^(north|south)(east|west)$/i.test(s)) return s;
  if (/^(east|west|north|south|central)$/i.test(s)) return s;
  return s.replace(
    /\b([A-Za-z]{3,}?)(east|west|north|south|central)\b/gi,
    (full, place, dir) => {
      const f = String(full || '').toLowerCase();
      if (['northeast', 'northwest', 'southeast', 'southwest'].includes(f)) return full;
      if (['east', 'west', 'north', 'south', 'central'].includes(f)) return full;
      return `${place} ${dir}`;
    }
  );
}

function formatDisplayName(raw) {
  let s = String(raw || '').trim();
  if (!s) return '';
  // HillsboroughEast-style tokens from OE/geo — but do not split Mc/Mac/O' compounds
  // (McMannen / McLeod / McNairy must stay intact).
  s = s.replace(/([a-z])([A-Z])/g, (full, a, b, offset, str) => {
    const lead2 = str.slice(Math.max(0, offset - 1), offset + 1); // e.g. "Mc" when matching cM
    const lead3 = str.slice(Math.max(0, offset - 2), offset + 1); // e.g. "Mac"
    if (/mc$/i.test(lead2) || /mac$/i.test(lead3) || /o'$/i.test(lead2)) return full;
    return `${a} ${b}`;
  });
  s = splitGluedDirectionSuffix(s);
  s = toTitleCaseName(s);
  if (!s) return '';
  s = splitGluedDirectionSuffix(s);
  s = s.replace(/\b([A-Za-z]+)\s+(East|West|North|South|Central)\b/g, (full, place, dir) => `${place} ${dir}`);
  s = s.replace(/'S\b/g, "'s");
  // Only rewrite flattened "Mcfoo" tokens; leave already-correct "McFoo" alone.
  s = s.replace(/\bMc([a-z])/g, (m, c) => `Mc${c.toUpperCase()}`);
  s = s.replace(/\bSt (?=[A-Z])/g, 'St. ');
  s = s.replace(/\bMt (?=[A-Z])/g, 'Mt. ');
  s = s.replace(/\bNw\b/g, 'NW');
  s = s.replace(/\bNe\b/g, 'NE');
  s = s.replace(/\bSe\b/g, 'SE');
  s = s.replace(/\bSw\b/g, 'SW');
  // Preserve dotted initials like H.J. / C.C. after title-casing.
  s = s.replace(/\b([A-Za-z])\.([A-Za-z])\./g, (m, a, b) => `${a.toUpperCase()}.${b.toUpperCase()}.`);
  // Only glued alphabetic seat letters like SHILOH-A (keep Davidson 1-B / Home - Paul).
  s = s.replace(/\b([A-Za-z]{4,})-([A-Za-z])\b/g, '$1 $2');
  s = s.replace(/\s+/g, ' ').trim();
  s = s.replace(/\bAme\b/g, 'AME');
  s = s.replace(/\bCme\b/g, 'CME');
  s = s.replace(/\bBt\b/g, 'BT');
  s = s.replace(/\bCfcc\b/g, 'CFCC');
  s = s.replace(/\bGtcc\b/g, 'GTCC');
  s = s.replace(/\bJr\b/g, 'JR');
  s = s.replace(/\bMlk\b/g, 'MLK');
  s = s.replace(/\bPca\b/g, 'PCA');
  s = s.replace(/\bEpc\b/g, 'EPC');
  s = s.replace(/\bEco\b/g, 'ECO');
  s = s.replace(/\bPcusa\b/g, 'PCUSA');
  s = s.replace(/\bPlc\b/g, 'PLC');
  s = s.replace(/\bIi\b/g, 'II');
  s = s.replace(/\bIii\b/g, 'III');
  s = s.replace(/\bIv\b/g, 'IV');
  s = s.replace(/\bUmc\b/g, 'UMC');
  s = s.replace(/\bUncg\b/g, 'UNCG');
  s = s.replace(/\bUncw\b/g, 'UNCW');
  s = s.replace(/\bVfd\b/g, 'VFD');
  s = s.replace(/\bNc A&T\b/g, 'NC A&T');
  return s;
}

// Balancing act: alias/geo heuristics are conservative and will keep missing cases.
// Prefer adding county+code pins here over widening auto-cleanup. Overrides win last
// (applied after alias index + geo merge). Workflow when a label is wrong:
//   1. Add COUNTY: { CODE: 'Desired Display Name' } below
//   2. node scripts/build_precinct_friendly_names.js
//   3. Spot-check that code and a few nearby good names did not regress
// Only broaden heuristics when the same smash/pattern hits many counties.
function applyManualOverrides(counties) {
  const overrides = {
    // The 2026 geometry's enr_desc fields carry the full Yancey precinct names.
    // Alias inference otherwise retains BUR/CAN/etc. from the structured codes.
    YANCEY: {
      '01 BUR': 'Burnsville',
      '02 CAN': 'Cane River',
      '03 EGY': 'Egypt',
      '04 RAM': 'Ramseytown',
      '05 GRE': 'Green Mountain',
      '06 JAC': 'Jacks Creek',
      '07 BRU': 'Brush Creek',
      '08 CRA': 'Crabtree',
      '09 SOU': 'South Toe',
      '10 PEN': 'Pensacola',
      '11 PRI': 'Prices Creek'
    },
    ALLEGHANY: {
      '01': 'Cherry Lane',
      '03A': 'Gap Civil',
      '04': 'Glade Creek',
      '06A': 'Prathers Creek'
    },
    ASHE: {
      '13': 'Obids'
    },
    BEAUFORT: {
      GILEA: 'Gilead'
    },
    BERTIE: {
      RX: 'Roxobel',
      SN: 'Snakebite',
      WD: 'Woodville',
      WH: 'Whites'
    },
    CARTERET: {
      BCRK: 'Broad Creek',
      ISLE: 'Emerald Isle'
    },
    CHOWAN: {
      '1': 'East Edenton',
      '2': 'West Edenton',
      '3': 'Rocky Hock',
      '4': 'Center Hill',
      '5': 'Wardville',
      '6': 'Yeopim'
    },
    // Forsyth County BOE November 2026 polling-place list. The statewide
    // shapefile carries only the precinct number in enr_desc for these six.
    FORSYTH: {
      '016': 'Sedge Garden United Methodist Church',
      '017': 'Glenn High School',
      '076': 'Agape Faith Church',
      '077': 'Southwest Elementary School',
      '085': 'East Forsyth High School',
      '124': 'Heavenview United Pentecostal Church'
    },
    MADISON: {
      'EBBS C': 'Ebbs Chapel',
      'HOT SP': 'Hot Springs',
      'MARS H': 'Mars Hill'
    },
    CHEROKEE: {
      ANNW: 'Andrews North Ward',
      ANSW: 'Andrews South Ward',
      CSON: 'Culberson',
      GCRK: 'Grape Creek',
      HIWA: 'Hiwassee Dam',
      MARB: 'Marble',
      PCHT: 'Peachtree',
      RGER: 'Ranger',
      TOPT: 'Topton',
      UNKA: 'Unaka'
    },
    BRUNSWICK: {
      SB02: 'Boiling Spring Lakes',
      SB01: 'Bolivia',
      CB02: 'Shallotte',
      CB03: 'Frying Pan',
      WB06: 'Grissettown',
      NB02: 'Leland',
      WB03: 'Longwood',
      NB03: 'Town Creek',
      NB05: 'Woodburn',
      CB01: 'Supply',
      WB01: 'Waccamaw'
    },
    CASWELL: {
      PH: 'Prospect Hill',
      PROVI: 'Providence'
    },
    JACKSON: {
      SDC: 'Sylva South Ward'
    },
    LEE: {
      A1: 'Southern Lee High School',
      A2: 'J Glenn Edwards Elementary School',
      B1: 'Deep River Elementary School',
      B2: 'BT Bullock Elementary School',
      C1: 'Greenwood Elementary School',
      C2: 'Tramway Elementary School',
      D1: 'JR Ingram Elementary School',
      D2: 'American Legion',
      E1: 'Broadway Elementary School',
      E2: 'East Lee Middle School'
    },
    WAYNE: {
      '01': 'Fremont Town Hall',
      '02': 'Eureka Methodist Church',
      '03': 'Little River Fire Station',
      '04': 'Pikeville Fire Station',
      '05': 'Belfast Fire Department',
      '06': 'Crossway Church',
      '07': 'New Hope Fire Station',
      '08': 'Oakland Fire Station',
      '09': 'Westwood United Methodist Church',
      '10': 'Word Of Truth Christian Fellowship',
      '11': 'Greenleaf Christian Church',
      '12': 'Adamsville Baptist Church',
      '13': 'Central Heights Free Will Baptist Church',
      '14': 'New Hope Friends Church',
      '15': 'Seven Springs Baptist Church',
      '16': 'American Legion Post 11',
      '17': 'St. James AME Zion Church',
      '18': 'Wages Bldg',
      '1920': 'First African Baptist Church',
      '21': 'St. Luke United Methodist Church',
      '22': 'Faith Alliance Church',
      '23': 'The Hydrant Wesleyan Church',
      '24': 'Woodmenlife Lodge 481 Grantham',
      '2530': 'Steele Memorial Library',
      '26': 'Dudley Fire Station',
      '27': 'Mays Chapel Church',
      '28': 'Indian Springs Fire Station',
      '29': 'Wayne County Public Library'
    },
    SCOTLAND: {
      '01-16': 'Scotland County Annex',
      '02-25': 'South Johnson Elementary School Gym',
      '03': 'Scotland Place',
      '04': 'National Guard Armory',
      '05-10': 'Gibson Fire Station',
      '06-89': 'Laurel Hill Community Center',
      '07': 'Wagram Recreation Center'
    },
    CURRITUCK: {
      CO: 'Coinjock'
    },
    GREENE: {
      ARBA: 'Arba',
      MAUR: 'Maury',
      BEAR: 'Bear Gardens',
      BULL: 'Bull Head',
      CAST: 'Castoria',
      HOOK: 'Hookerton',
      'SH#1': 'Snow Hill',
      SHIN: 'Shine',
      SUGG: 'Sugg',
      WALS: 'Walstonburg'
    },
    GATES: {
      '1': 'Gates County Community Center',
      '2': 'Eure Fire Department',
      '3': 'Gates Fire Department',
      '4N': 'Sunbury Sub Station 2',
      '4S': 'Sunbury Fire Station',
      '5': 'Hobbsville Fire Department'
    },
    GUILFORD: {
      CG1: 'Bur-Mil Club',
      CG2: 'Jesse Wharton Elementary School',
      CG3A: 'Bass Chapel United Methodist Church',
      CG3B: 'Calvary Christian Center',
      FEN1: 'Brown Recreation Center',
      FEN2: 'Southeast Baptist Church',
      FR1: 'Unitarian Universalist Church',
      FR2: 'Jamestown Presbyterian Church',
      FR3: 'Collins Grove United Methodist Church',
      FR4: 'GTCC Ceasar Cone II Aviation Bldg',
      FR5A: 'Pearce Elementary School',
      FR5B: 'Mercy Hill Church',
      G01: 'Greensboro Farmers Curb Market',
      G02: 'Proximity United Methodist Church',
      G03: 'East White Oak Baptist Church',
      G04: 'Genesis Baptist Church',
      G05: 'Peeler Recreation Center',
      G06: 'Bessemer Elementary School',
      G07: 'Smith Senior Center',
      G08: 'Rankin Elementary School',
      G09: 'Craft Recreation Center',
      G10: 'White Oak Grove Baptist Church',
      G11: "St Benedict's Parish Center",
      G12: 'First Baptist Church - Greensboro',
      G13: 'First Friends Meeting',
      G14: 'St Andrews Episcopal Church',
      G15: 'Peace United Church of Christ',
      G16: 'Christ United Methodist Church - Greensboro',
      G17: 'Sternberger Elementary School',
      G18: 'Irving Park Elementary School',
      G19: 'Newlyn St United Methodist Church',
      G20: 'Page High School',
      G21: 'Mendenhall Middle School',
      G22: 'Irving Park United Methodist Church',
      G23: 'Lawndale Baptist Church',
      G24: 'Christ Lutheran Church',
      G25: 'Cathedral of His Glory',
      G26: 'Piedmont Classical High School',
      G27: 'Glenn McNairy Branch Library',
      G28: 'Covenant Grace Church',
      G29: 'Lewis Recreation Center',
      G30: 'Mt Pisgah Church',
      G31: 'General Greene Elementary School',
      G32: 'Claxton Elementary School',
      G33: 'First Lutheran Church',
      G34: 'Westminster Presbyterian Church',
      G35: 'Dormition of the Theotokos',
      G36: 'Morehead Elementary School',
      G37: 'Muirs Chapel United Methodist Church',
      G38: 'Friendly Ave Church of Christ',
      G39: 'Friendly Ave Baptist Church',
      G40A1: 'St Paul Catholic Church',
      G40A2: 'Kernodle Middle School',
      G40B: 'St Barnabas Episcopal Church',
      G41A: 'Guilford College United Methodist Church',
      G41B: 'Jefferson Elementary School',
      'G42-A': 'Faith Presbyterian Church',
      'G42-B': 'Friends Homes at Guilford',
      G43: 'Western Guilford High School',
      G44: 'Greensboro College Reynolds Center',
      G45: 'UNCG-Elliot University Center',
      G46: 'Warnersville Recreation Center',
      G47: 'Glenwood Presbyterian Church',
      G48: 'Lindley Recreation Center',
      G49: 'Cedar Grove Tabernacle of Praise',
      G50: "St John's United Methodist Church",
      G51: 'Glenwood Recreation Center',
      G52: 'Foust Elementary School',
      G53: 'East Market Seventh Day Adventist Church',
      G54: 'Southside Baptist Church',
      G55: 'Frazier Elementary School',
      G56: 'Mt Tabor United Methodist Church',
      G57: 'Allen Middle School',
      G58: 'Smith High School',
      G59: 'Hemphill Branch Library',
      G60: 'Lutheran Church of Our Father',
      G61: 'Alderman Elementary School',
      G62: 'Grace Life Church',
      G63: 'Emergency Services Training Room',
      G64: 'Guilford Baptist Church',
      G65: 'Pilot Elementary School',
      G66: 'Gate City Baptist Church',
      G67: 'Bethel AME Church',
      G68: 'NC A&T Academic Classroom',
      G69: 'Reid Memorial CME Church',
      G70: 'Washington Montessori School',
      G71: 'Mt Olivet AME Zion Church',
      G72: 'Hairston Middle School',
      G73: 'Trinity AME Zion Church',
      G74: 'Bluford Elementary School',
      G75: 'Mt Zion Baptist Church',
      GIB: 'Gibsonville Community Center',
      GR: 'Nathanael Greene Elementary School',
      H01: 'Hilliard Memorial Baptist Church',
      H02: 'Wesley Memorial Methodist Church',
      H03: 'Beloved Community UMC (The)',
      H04: 'Allen Jay Recreation Center',
      H05: 'Williams Memorial CME',
      H06: 'Bales Memorial Wesleyan Church',
      H07: 'Mt Calvary Holy Church',
      H08: 'Gethsemane Baptist Church',
      H09: 'Morehead Recreation Center',
      H10: 'Temple Memorial Baptist Church',
      H11: 'Montlieu Academy of Technology',
      H12: 'Kirkman Park School',
      H13: 'High Point Friends Meeting',
      H14: 'Emerywood Baptist Church',
      H15: 'Forest Hills Presbyterian Church',
      H16: "St Mary's Community Life Center",
      H17: 'Conrad Memorial Baptist Church',
      H18: 'Andrews High School',
      H19A: 'Greater First United Baptist Church',
      H19B: 'Pennybyrn at Maryfield',
      H20A: 'Oakview Baptist Church',
      H20B: 'Northwood Community Center',
      H21: 'Oakview Recreation Center',
      H22: 'High Point Parks & Rec. Adm. Bldg.',
      H23: 'Manna Church High Point',
      H24: 'Community Bible Church',
      H25: 'Tabernacle Baptist Church',
      H26: 'Deep River Church of Christ',
      'H27-A': 'Deep River Recreation Center',
      'H27-B': 'Deep River Friends Meeting',
      H28: 'First Christian Church of High Point',
      H29A: "Turner's Chapel AME Church",
      H29B: 'Hickory Grove United Methodist Church',
      JAM1: 'Jamestown Town Hall',
      JAM2: 'Friendly Hills Church (PCA)',
      JAM3: 'Sedgefield Presbyterian Church',
      JAM4: 'Haynes-Inman Education Center',
      JAM5: 'Fairfield Community Church',
      JEF1: 'McLeansville Baptist Church',
      JEF2: 'Calvary Baptist Church',
      JEF3: 'Piedmont Baptist Association',
      JEF4: 'Alamance Presbyterian Church',
      MON1: 'Forge Church',
      MON2A: 'Brightwood Elementary School',
      MON2B: 'Lebanon Baptist Church',
      MON3: 'Locust Grove Baptist Church',
      NCGR1: 'Center United Methodist Church',
      NCGR2: 'St Thomas Chapel Pentecostal',
      NCLAY1: 'Community in Christ Presbyterian Church',
      NCLAY2: 'Southeast Middle School',
      NDRI: 'Shady Grove Wesleyan Church',
      NMAD: 'Monticello-Brown Summit Elem School',
      NWASH: 'Hope River Church',
      OR1: 'Oak Ridge Town Hall',
      OR2: 'Oak Ridge United Methodist Church',
      PG1: 'Kirkman Municipal Building',
      PG2: 'Pleasant Garden Baptist Church',
      RC1: 'Eastern Guilford Middle School',
      RC2: 'First Baptist of Whitsett',
      SCLAY: 'Monnett Road Baptist Church',
      SDRI: 'Smith Grove Baptist Church',
      SF1: 'Summerfield Community Center',
      SF2: 'First Baptist - Summerfield',
      SF3: 'Morehead United Methodist Church',
      SF4: 'Pleasant Ridge Christian Church',
      SMAD: 'New Bessemer Baptist Church',
      STOK: 'Stokesdale Town Hall',
      SUM1: 'Rehobeth Church',
      SUM2: 'South Elm Street Baptist Church',
      SUM3: 'Living Waters Baptist Church',
      SUM4: 'Community Baptist Church',
      SWASH: 'Fire Station #28'
    },
    GRANVILLE: {
      ANTI: 'Antioch',
      BERE: 'Berea',
      BTNR: 'Butner',
      CORI: 'Corinth',
      CRDL: 'Credle',
      CRDM: 'Creedmoor',
      EAOX: 'East Oxford',
      MTEN: 'Mt. Energy',
      OKHL: 'Oak Hill',
      SALM: 'Salem',
      SASS: 'Sassafras Fork',
      SOOX: 'South Oxford',
      TYHO: 'Tally Ho',
      WILT: 'Wilton',
      WOEL: 'West Oxford Elementary'
    },
    DARE: {
      FRCO: 'Frisco'
    },
    COLUMBUS: {
      P01A: 'Bogue',
      P06: 'Cerro Gordo',
      P07: 'Chadbourn',
      P14: 'Ransom',
      P15: 'Tatum',
      P16B: 'Waccamaw',
      P82: 'NW Whiteville'
    },
    DAVIE: {
      '01': 'North Calahaln',
      '02': 'South Calahaln',
      '03': 'Clarksville',
      '04': 'Cooleemee',
      '05': 'Farmington',
      '06': 'Fulton',
      '07': 'Jerusalem',
      '09': 'South Mocksville',
      '10': 'East Shady Grove',
      '11': 'West Shady Grove',
      '12': 'Smith Grove',
      '13': 'Hillsdale'
    },
    JONES: {
      P01: 'Beaver Creek',
      P02: 'Chinquapin',
      P03: 'Cypress Creek',
      P04: 'Pollocksville',
      P05: 'Trenton',
      P06: 'Tuckahoe',
      P07: 'White Oak'
    },
    ONSLOW: {
      '0NE22A': 'Enon Chapel Baptist Church',
      '0NE22B': 'Centerview Baptist Church',
      NE22A: 'Enon Chapel Baptist Church',
      NE22B: 'Centerview Baptist Church'
    },
    HAYWOOD: {
      P: 'Pigeon'
    },
    MARTIN: {
      GSN: 'Goose Nest',
      GRF: 'Griffins',
      HMT: 'Hamilton',
      JMV: 'Jamesville'
    },
    MCDOWELL: {
      'WEST M': 'West Marion'
    },
    MOORE: {
      'EUR-WP': 'Eureka/Whispering Pines',
      PHC: 'Pinehurst C',
      SSP: 'South Southern Pines'
    },
    NASH: {
      P01A: 'Bailey',
      P05A: 'Coopers',
      P08A: 'Nashville',
      P09A: 'Castalia',
      P10A: 'Griffins',
      P11A: 'Red Oak',
      P15A: 'Oak Level'
    },
    'NEW HANOVER': {
      CF01: 'Wrightsboro School',
      CF02: 'Castle Hayne Elementary',
      CF05: 'CFCC-North Campus-McKeithan Center',
      CF06: 'Northside Baptist Church',
      FP03: 'Kure Beach Town Hall',
      FP04: 'Myrtle Grove Middle School',
      FP06: 'Bellamy Elementary School',
      FP07: 'Anderson Elementary School',
      FP08: 'Carolina Beach Muni Complex Rec Center',
      H01: 'Cape Fear Christian Church',
      H02: 'Northeast Regional Library',
      H04: 'College Park Elementary School',
      H05: 'Blair Elementary School',
      H06: 'Freedom Baptist Church',
      H08: 'Ogden Elementary School',
      H10: 'Eaton Elementary School',
      H11: 'Coastal Community Baptist Church',
      H12: 'Porters Neck Elementary School',
      H13: 'Porters Neck Village',
      M02: 'Masonboro Elementary School',
      M03: 'Moose Lodge',
      M04: 'United Advent Christian Church',
      M06: 'Myrtle Grove Baptist Church',
      M07: 'Harbor United Methodist Church',
      W03: 'MLK Center',
      W08: 'Board of Education-Spencer Building',
      W12: 'Forest Hills School',
      W15: 'Career Readiness Academy at Mosley PLC',
      W16: 'Lifepoint Church',
      W17: 'Holly Tree Elementary School',
      W21: 'Codington Elementary School',
      W25: 'CFCC McLeod Building',
      W26: 'Sunset Park Elementary School',
      W27: 'Freeman Elementary School',
      W29: 'Williston Middle School',
      W30: 'Cape Fear Presbyterian Church',
      W31: 'New Hanover County Senior Resource Center',
      W33: 'Bradley Creek Elementary School',
      W34: 'UNCW Warwick Center',
      W35: 'Wesley Memorial UMC Activity Building',
      WB: 'Wrightsville Beach Town Hall'
    },
    NORTHAMPTON: {
      CREEKS: 'Creeksville',
      GALATI: 'Galatia',
      GAPL: 'Garysburg/Pleasant Hill',
      GASTON: 'Gaston',
      'LAKE G': 'Lake Gaston',
      LASKER: 'Lasker',
      NEWTOW: 'Newtown',
      'RICH S': 'Rich Square',
      SEABOA: 'Seaboard',
      SEVERN: 'Severn'
    },
    CLEVELAND: {
      BETHWR: 'Bethware',
      BR: 'Broad River',
      CASAR: 'Casar',
      FALSTN: 'Fallston',
      GROVER: 'Grover',
      KINGST: 'Kingstown',
      'KM N': 'Kings Mountain North',
      'KM S': 'Kings Mountain South',
      LATT: 'Lattimore',
      LAWNDL: 'Lawn Dale',
      'MRB-YO': 'Mooresboro-Young',
      MULLS: 'Mulls',
      OAKGRV: 'Oak Grove',
      POLKVL: 'Polkville',
      RIPPY: 'Rippy',
      'S 4A': 'Shelby North',
      'S 5': 'Shelby East',
      'S C': 'Shelby Central',
      'S E': 'Shelby East',
      'S N': 'Shelby North',
      'S S': 'Shelby South',
      SHANGI: 'Shanghai',
      WACO: 'Waco'
    },
    ORANGE: {
      CA: 'Carr',
      CB1: 'Carrboro',
      HE: 'Hillsborough East',
      OW1: 'Owasa',
      WW1: 'Westwood'
    },
    PERQUIMANS: {
      'EAST H': 'East Hertford',
      'NEW HO': 'New Hope',
      'WEST H': 'West Hertford'
    },
    STANLY: {
      '0015': 'Badin',
      '0021': 'Endy',
      '0026': 'Tyson',
      '0120': 'Almond'
    },
    SURRY: {
      '12': 'Mt Airy 1',
      '15': 'Mt Airy 5',
      '16': 'Mt Airy 6',
      '17': 'Mt Airy 7',
      '19': 'Mt Airy 9'
    },
    SWAIN: {
      BC1: 'Bryson City 1',
      BC2: 'Bryson City 2',
      WHCH: 'Whittier/Cherokee'
    },
    UNION: {
      '0005': 'Monroe Fire Department, Station 4',
      '001': 'Iglesia de Dios (Church of God)',
      '0019': 'Mineral Springs VFD',
      '002': 'J. Ray Shute Center',
      '0020A': 'Waxhaw VFD',
      '0020B': 'Waxhaw Bible Church',
      '003': "St. Luke's Lutheran Church",
      '0030': 'Cornerstone Community Church',
      '004': 'Sutton Park Recreation Center',
      '0044': 'Millbridge Clubhouse',
      '0045': 'New Town Elementary',
      '006': 'Benton Heights Presbyterian Church',
      '007': 'Mt. Carmel Church',
      '008': 'Wingate Community Center',
      '009': 'Edwards Memorial Library',
      '010': 'The Old Armory',
      '011': 'Euto Baptist Church',
      '012': 'Bethlehem Presbyterian Church',
      '013': 'Unionville VFD',
      '014': 'Indian Trail Library',
      '015': 'Stallings Government Center',
      '016': 'Hemby Bridge Elementary School',
      '017A': 'Wesley Chapel Elementary School',
      '017B': 'Siler Presbyterian Church',
      '018': 'Wesley Chapel VFD - Weddington Station',
      '021': 'Jackson VFD',
      '022': 'Hermon Baptist Church',
      '023': 'Griffith Road VFD',
      '024': 'Prospect Elementary School',
      '025': 'Rock Rest Elementary School',
      '026': 'Union Baptist Church',
      '027': "Allen's Crossroads VFD",
      '028A': 'Sandy Ridge Elementary School',
      '028B': 'Marvin Elementary School',
      '028C': 'Marvin AME Zion Church',
      '028D': 'Kensington Elementary School',
      '029A': 'Shiloh Valley Elementary School',
      '029B': 'Brandon Oaks Clubhouse',
      '029C': 'Stallings VFD',
      '031': 'Grace Baptist Church',
      '032': 'Fairview Elementary School',
      '033': 'Waxhaw Elementary School',
      '034': 'Midway Baptist Church',
      '035': 'Rock Hill AME Zion Church',
      '036': 'Crossroads AME Zion Church',
      '037A': 'Stallings Elementary School',
      '037B': 'The Divide Clubhouse',
      '038A': 'Sardis Elementary School',
      '038B': 'Lake Park Community Center',
      '039': 'Porter Ridge Elementary School',
      '040': 'Spirit of Joy Lutheran Church',
      '041': 'Weddington Elementary School',
      '042': 'New Salem Baptist Church',
      '043': 'Winchester Community Center'
    },
    WILSON: {
      PRBL: 'Black Creek',
      PRCR: 'Crossroads',
      PRGA: 'Gardners',
      PROL: 'Old Fields',
      PRSA: 'Saratoga',
      PRSP: 'Spring Hill',
      PRST: 'Stantonsburg',
      PRTA: 'Taylors',
      PRTO: 'Toisnot',
      PRWA: 'Wilson A',
      PRWB: 'Wilson B',
      PRWC: 'Wilson C',
      PRWD: 'Wilson D',
      PRWE: 'Wilson E',
      PRWH: 'Wilson H',
      PRWI: 'Wilson I',
      PRWJ: 'Wilson J',
      PRWK: 'Wilson K',
      PRWL: 'Wilson L',
      PRWM: 'Wilson M',
      PRWN: 'Wilson N',
      PRWP: 'Wilson P',
      PRWQ: 'Wilson Q',
      PRWR: 'Wilson R'
    },
    VANCE: {
      CC: 'Community College',
      EH1: 'Central Henderson',
      HTOP: 'South Henderson',
      KITT: 'Kittrell',
      MIDD: 'Middleburg',
      NH: 'New Hope',
      NH1: 'Central Henderson',
      NV: 'Northern Vance',
      SCRK: 'Sandy Creek',
      SH1: 'South Henderson',
      SH2: 'South Henderson',
      WH: 'West Henderson'
    },
    CATAWBA: {
      '28': 'St. Stephens',
      '29': 'St. Stephens'
    },
    CRAVEN: {
      VE14: 'Van-Ep (Vanceboro)',
      N4: 'H.J. Macdonald'
    },
    IREDELL: {
      'CH-A': 'Chambersburg A',
      'CH-B': 'Chambersburg B',
      'SH-A': 'Shiloh A',
      'SH-B': 'Shiloh B'
    },
    MCDOWELL: {
      'M.COVE': 'Montford Cove',
      'N.COVE': 'North Cove'
    }
  };

  for (const [county, countyOverrides] of Object.entries(overrides)) {
    if (!counties[county]) counties[county] = {};
    for (const [code, displayName] of Object.entries(countyOverrides)) {
      counties[county][code] = formatDisplayName(displayName);
    }
  }

  // Use a consistent display format for Davidson precinct suffixes in Iredell.
  Object.assign(counties.IREDELL, {
    DV1A1A: 'Davidson 1-A',
    'DV1B-1': 'Davidson 1-B',
    'DV2A-1': 'Davidson 2-A',
    'DV2B-1': 'Davidson 2-B',
    DV3A: 'Davidson 3-A'
  });

  // Cumberland County BOE precinct names, including the official split suffixes.
  // https://libraryapp.cumberlandcountync.gov/departments/election-group/elections/resources/polling-sites/cumberland-county-precincts-and-polling-sites
  Object.assign(counties.CUMBERLAND ||= {}, {
    'AL51-1': 'Alderman 1',
    'AL51-2': 'Alderman 2',
    'AL51-3': 'Alderman 3',
    'CL57-1': 'Cliffdale West 01',
    'CL57-2': 'Cliffdale West 02',
    CU02: 'Cumberland 02',
    EO01: 'Eastover 01',
    EO02: 'Eastover 02',
    G10A: 'Stoney Point 02',
    G10B: 'Hope Mills 04',
    G10C: 'Stoney Point 01',
    G11B: 'Manchester',
    G1A: 'Cross Creek 02',
    G1B: 'Judson - Vander',
    G2A: 'Cross Creek 09',
    'G2C-1': 'Cross Creek 23-1',
    'G2E-1': 'West Area 01',
    'G2E-2': 'West Area 02',
    'G3A-1': "Pearce's Mill 02A",
    'G3A-2C': "Pearce's Mill 02C",
    G3B: 'Cross Creek 11',
    G3C: "Pearce's Mill 03",
    G4A: 'Cross Creek 30',
    G4B: 'Cross Creek 20',
    G4C: "Pearce's Mill 04",
    'G5A-1': 'Auman 01',
    'G5A-2': 'Auman 02',
    'G5B-1': 'Cross Creek 28-1',
    'G5B-2': 'Cross Creek 28-2',
    G5C: 'Brentwood',
    G6A: 'Stedman',
    G6B: 'Beaver Dam',
    G6C: 'Cedar Creek',
    G7A: 'Black River',
    G7B: 'Wade',
    G8A: 'Cumberland 04',
    G8B: 'Cumberland 01A',
    G8C: 'Cumberland 03',
    G8D: 'Hope Mills 01A',
    'G9A-3': 'Hope Mills 03A',
    'G9B-1': 'Hope Mills 02A',
    'G9B-2': 'Hope Mills 02B',
    MR02: 'Morganton Rd 02',
    'SL78-3': 'Spring Lake 03'
  });

  // Beaufort County BOE polling-place list uses PS Jones Ward 3.
  // https://beaufortncboe.org/sites/beaufortncboe.org/files/attachments/2025-11/2026%20Election%20Day%20Polling%20Places.pdf
  counties.BEAUFORT.PSJW3 = 'PS Jones Ward 3';

  // NCSBE November 3, 2026 Election Day polling places for code-only map labels.
  // https://s3.amazonaws.com/dl.ncsbe.gov/ENRS/2026_11_03/polling_place_20261103.csv
  // Mecklenburg .1 map codes use the matching PCT base in the state file.
  Object.assign(counties.CABARRUS ||= {}, {
    "01-02": "Flowes Store Volunteer Fire Station",
    "01-04": "Hickory Ridge Middle School",
    "01-07": "Harrisburg Elementary School",
    "01-08": "Rocky River Elementary School",
    "01-10": "Harrisburg Town Hall",
    "01-11": "Providence Baptist Church",
    "02-01": "Rock Hill AME Zion Church",
    "02-02": "Furr Elementary School",
    "02-03": "Jay M Robinson High School",
    "02-06": "Winecoff Elementary School",
    "02-08": "Odell Primary School",
    "02-09": "Cox Mill Elementary School",
    "02-10": "Weddington Hills Elementary School",
    "03-00": "Gilwood Presbyterian Church",
    "04-01": "Mt. Olivet Methodist Church",
    "04-03": "New Hope Lutheran Church",
    "04-08": "Northwest Cabarrus High School",
    "04-09": "Covenant Presbyterian Church",
    "04-11": "Kannapolis YMCA",
    "04-12": "Second Presbyterian Church",
    "04-13": "Cabarrus Shrine Club",
    "05-00": "Concord Middle School",
    "06-00": "Cross Of Christ Lutheran Church",
    "07-00": "Bethlehem Church",
    "08-00": "Mt. Pleasant High School",
    "09-00": "Georgeville Fire Station",
    "10-00": "Bethel Elementary School",
    "11-01": "Kerr Memorial Baptist Church",
    "11-02": "Center United Methodist Church",
    "12-03": "All Saints Episcopal Church",
    "12-04": "Concord High School",
    "12-05": "Cabarrus Senior Center",
    "12-08": "Hartsell Recreation Center",
    "12-09": "Wolf Meadow Elementary School",
    "12-11": "Epworth United Methodist Church",
    "12-12": "Central Cabarrus High School",
    "12-13": "1st Missionary Baptist Ch-Gateway Worship Center",
    "12-14": "St. James Catholic Church"
  });
  Object.assign(counties.DURHAM ||= {}, {
    "56": "St. Stephens Episcopal Church-Parish Hall",
    "30-3": "East Regional Library",
    "30-4": "Spring Valley Elementary School",
    "33-1": "Bethesda Elementary School",
    "33-2": "Lowe's Grove Baptist Church",
    "35-4": "Lyons Farm Elementary School",
    "35-5": "Zakat Foundation Of America Community Center",
    "55-11": "Weaver Street Center",
    "55-49": "NCCU - Turner Law Bldg"
  });
  Object.assign(counties.MECKLENBURG ||= {}, {
    "100": "Good Shepherd Presbyterian Church",
    "101": "Church Of Jesus Christ Latter Day Saints (101)",
    "102": "Iglesia Pentecostal El Tabernaculo De La Uncion",
    "103": "Cross And Crown Lutheran Church",
    "104": "Devonshire Elementary School",
    "105": "Newell Elementary School",
    "106": "McClintock Middle School",
    "108": "Hickory Grove Baptist Church",
    "109": "Hawthorne Lane United Methodist Church",
    "110": "Union Presbyterian Seminary",
    "111": "Beverly Woods Elementary School",
    "112": "Messiah Lutheran Church",
    "113": "St. Francis United Methodist Church",
    "114": "South Mecklenburg High School",
    "115": "Truelife Fellowship Church",
    "116": "Logan Chapel CME Church",
    "117": "East Mecklenburg High School",
    "118": "Providence High School",
    "119": "Providence Road Church Of Christ",
    "120": "Starmount Church",
    "121": "William Davie Park",
    "122": "Lake Wylie Elementary School",
    "123": "Northridge Middle School",
    "124": "Hickory Grove Elementary School",
    "125": "Piney Grove Elementary School",
    "126": "Governor's Village Stem Academy-Lower",
    "127": "Hopewell Baptist Church",
    "128": "Mallard Creek Elementary School",
    "129": "Pineville Elementary School",
    "130": "Cokesbury United Methodist Church",
    "131": "Calvary Church",
    "132": "Newell Presbyterian Church",
    "133": "Huntersville United Methodist Church",
    "134": "Bradley Middle School",
    "135": "Winding Springs Elementary School",
    "136": "Cpcc Levine Campus",
    "137": "Polo Ridge Elementary",
    "138": "Olympic High School",
    "140": "Harrison United Methodist Church",
    "141": "Formerly University City Regional Library",
    "142": "Lake Norman Baptist Church",
    "143": "Lake Forest Community Church",
    "144": "St. Matthew Catholic Church",
    "145": "Hickory Grove Baptist Church North Campus",
    "146": "Turning Point Academy - Former Performance Learning Center",
    "147": "Pace Academy At Ee Waddell",
    "148": "Community House Middle School",
    "149": "Joseph W Grier Academy",
    "150": "Cooks Memorial Presbyterian Church",
    "151": "Croft Community School",
    "200": "Berryhill Baptist Church",
    "201": "J H Gunn Elementary School",
    "202": "Cornelius Town Hall",
    "203": "Islamic Culture Center",
    "205": "Reedy Creek Elementary School",
    "206": "Davidson Town Hall",
    "207": "Huntersville Elementary School",
    "208": "Bethel Presbyterian Church",
    "209": "Long Creek Elementary School",
    "210": "McCrorey YMCA",
    "211": "Hornets Nest Elementary School",
    "212": "Stoney Creek Elementary School",
    "213": "Statesville Road Elementary School",
    "214": "University City United Methodist Church",
    "215": "Matthews Community Center",
    "216": "Crown Point School",
    "217": "Christ Covenant Church",
    "218": "Mt Harmony Baptist Church",
    "219": "Mint Hill Town Hall",
    "220": "Mint Hill Masonic Lodge #742",
    "221": "Philadelphia Presbyterian Church",
    "222": "Oakdale Elementary School",
    "224": "Garden Memorial Presbyterian Church",
    "225": "Belle Johnston Community Center",
    "226": "McAlpine Elementary School",
    "227": "McKee Road Elementary School",
    "228": "Kennedy Middle School",
    "229": "Christ The King Lutheran Church",
    "230": "Berewick Recreation Center",
    "231": "Pineville United Methodist Church",
    "232": "South Mecklenburg Presbyterian Church",
    "233": "Elizabeth Lane Elementary School",
    "234": "Northeast Middle School",
    "235": "Lebanon Road Elementary School",
    "236": "Blair Road United Methodist Church Inc",
    "237": "University Meadows Elementary School",
    "239": "Mallard Creek Recreation Center",
    "240": "Community In Christ Lutheran Church",
    "241": "J M Alexander Middle School",
    "242": "Jetton Park",
    "243": "Steele Creek Presbyterian Church At Pleasant Hill",
    "001": "Westminster Presbyterian Church",
    "002": "St. John's Baptist Church",
    "003": "Cochrane Collegiate Academy",
    "004": "Gateway Baptist Church",
    "005": "Third Presbyterian Church",
    "006": "Amity Presbyterian Church",
    "007": "Randolph Middle School",
    "008": "Myers Park Traditional Elementary School",
    "009": "Covenant Presbyterian Church",
    "010": "Holy Trinity Greek Orthodox Cathedral",
    "011": "Greater Mount Moriah Baptist Church",
    "012": "Bruns Ave Elementary",
    "013": "Carole Hoefener Center",
    "014": "Hawthorne Academy",
    "015": "Midwood Baptist Church",
    "016": "East Stonewall AME Zion Church",
    "017": "Billingsville Leadership Academy",
    "018": "Eastover Elementary School",
    "019": "Myers Park High School",
    "020": "Avondale Presbyterian Church",
    "021": "Sedgefield United Methodist Church",
    "022": "Greater Galilee Baptist Church",
    "023": "Bishop Spaugh Admin Center",
    "024": "Bette Rae Thomas Recreation Center",
    "025": "West Charlotte Recreation Center",
    "026": "Ebenezer Baptist Church",
    "027": "Highland Renaissance Academy",
    "028": "Shamrock Gardens Ele School",
    "029": "Merry Oaks Elementary School",
    "030": "Highland Mill Montessori",
    "031": "Charles H Parker Academic Center",
    "032": "Christ Episcopal Church",
    "033": "Eastway Middle School",
    "034": "Oakhurst Steam Academy",
    "035": "Naomi Drenan Recreation Center",
    "036": "Providence Baptist Church",
    "037": "Pinewood Elementary School",
    "038": "Charlotte Presbyterian Church",
    "039": "Southview Recreation Center",
    "040": "Thomasboro Academy",
    "041": "Hoskins Avenue Baptist Church",
    "042": "Hidden Valley School",
    "043": "Garinger High School",
    "044": "The Church Of Jesus Christ Of Latter Day Saints",
    "045": "Windsor Park Elementary School",
    "046": "Wtvi Television Station",
    "047": "Mint Museum Randolph",
    "048": "Providence United Methodist Church",
    "049": "St. Luke's Lutheran Church",
    "050": "Tyvola Senior Center",
    "051": "Salvation Army Club",
    "052": "St. Mark's United Methodist Church",
    "053": "Greater Fellowship Missionary Baptist Church",
    "054": "Oaklawn Language Academy",
    "055": "Lincoln Heights Montessori School",
    "056": "Druid Hills Academy",
    "057": "Sharon Presbyterian Church",
    "058": "Starmount Academy Of Excellence",
    "059": "Montclaire Elementary School",
    "060": "Briarwood Elementary School",
    "061": "Methodist Home Recreation Center",
    "062": "Albemarle Road Elementary School",
    "063": "Idlewild Elementary",
    "064": "Ben Salem Presbyterian Church",
    "065": "Sardis Presbyterian Church",
    "066": "Rama Road Elementary School",
    "067": "Lansdowne Elementary School",
    "068": "St. Stephen United Methodist Church",
    "069": "Olde Providence Elementary School",
    "070": "Reformed Theological Seminary",
    "071": "Sharon Elementary School",
    "072": "Carmel Presbyterian Church",
    "073": "Heathstead Community Center",
    "074": "Alexander Graham Middle School",
    "075": "South Park Christian Church",
    "076": "Forest Hill Church",
    "077": "Cpcc Harper Campus",
    "078.1": "Charlotte Church Of Pentecost",
    "079": "Tuckaseegee Elementary School",
    "080": "Thrift Baptist Church",
    "081": "Allenbrook Elementary School",
    "082": "Greenville Memorial AME Zion Church",
    "083": "Albemarle Road Middle School",
    "084": "Lawrence Orr Elementary School",
    "085": "Eri Event Center",
    "086": "Carmel Middle School",
    "087": "Pineville Church Of The Nazarene",
    "088": "Living Saviour Lutheran Church",
    "089": "Coulwood Stem Academy",
    "090": "South Charlotte Middle School",
    "091": "Providence Presbyterian Church",
    "092": "Quail Hollow Presbyterian Church",
    "093": "Church Of Jesus Christ Latter Day Saints (093)",
    "094": "Albemarle Road Recreation Center",
    "095": "Hickory Grove United Methodist Church",
    "096": "Greylyn Business Park",
    "097": "Sterling Elementary School",
    "098": "Victory Christian Center",
    "099": "Greenway Park Elementary School",
    "107.1": "Rockwell AME Zion Church",
    "139.1": "Hawk Ridge Elementary School",
    "204.1": "Back Creek Presbyterian Church",
    "223.1": "Mountain Island Church Of Christ",
    "238.1": "David Cox Road Elementary School"
  });
  Object.assign(counties.WAKE ||= {}, {
    "01-01": "Brooks Avenue Church Of Christ",
    "01-02": "Unitarian Universalist Fellowship Of Raleigh",
    "01-03": "St. Johns Baptist Church",
    "01-04": "Oberlin Magnet Middle School",
    "01-05": "White Memorial Presbyterian Church",
    "01-06": "Oberlin Regional Library",
    "01-07": "Bulla Youth Center At Edenton Street UMC",
    "01-09": "Our Savior Lutheran Church",
    "01-10": "Westminster Presbyterian Church",
    "01-11": "Root Elementary School",
    "01-12": "Emmanuel Baptist Church",
    "01-13": "St. Matthew AME Church",
    "01-14": "Open Table United Methodist Church",
    "01-15": "Douglas Elementary School",
    "01-16": "Glen Eden Pilot Park Comm Cntr",
    "01-17": "St. Marks United Methodist Church",
    "01-18": "Eastgate Park Community Center",
    "01-19": "Poe Magnet Elementary School",
    "01-20": "Roberts Park Community Center",
    "01-21": "Carolina Pines Community Center",
    "01-22": "Southeast Raleigh Magnet High School",
    "01-23": "Pullen Community Center",
    "01-25": "Walnut Terrace",
    "01-26": "John Chavis Memorial Park Community Center",
    "01-27": "Project Enlightenment",
    "01-28": "Powell Elementary School",
    "01-29": "Lacy Elementary School",
    "01-30": "Brooks Museums Magnet Elementary School",
    "01-31": "Method Community Center",
    "01-32": "Thomas G Crowder Woodland Center",
    "01-33": "Martin Gt Magnet Middle School",
    "01-34": "Tarboro Road Community Center",
    "01-35": "Carnage Middle School",
    "01-36": "Kiwanis Park And Neighborhood Center",
    "01-37": "Hudson Memorial Presbyterian Church",
    "01-38": "Brentwood Park And Neighborhood Center",
    "01-39": "Optimist Park Community Center",
    "01-40": "Worthdale Community Center",
    "01-41": "Combs Leadership Magnet Elementary School",
    "01-42": "Millbrook Exchange Park Community Center",
    "01-43": "St. Raphael Catholic Church",
    "01-44": "Millbrook Elementary Magnet School",
    "01-45": "The King's Chapel",
    "01-46": "Green Road Park Community Center",
    "01-47": "North Ridge Elementary School",
    "01-48": "Western Boulevard Presbyterian Church",
    "01-49": "All Sts Antiochian Orthodox Christian Church",
    "01-50": "Macedonia New Life Church",
    "01-51": "North Bend Clubhouse",
    "02-01": "Baileywick Road Elementary School",
    "02-02": "Pleasant Union Elementary School",
    "02-03": "Faith Harvest Church",
    "02-04": "Brassfield Elementary School",
    "02-05": "Northern Wake Fire Department Station #3",
    "02-06": "North Raleigh Church Of Christ",
    "03-01": "Apex Friendship Middle School",
    "03-02": "New Hill Community Center",
    "04-01": "Cary Presbyterian Church",
    "04-02": "Christ The King Lutheran Church",
    "04-03": "Cary Fire Station # 9",
    "04-04": "Cary Elementary School",
    "04-05": "Reedy Creek Middle School",
    "04-06": "Farmington Woods Elem School",
    "04-07": "Fellowship Of Christ Presbyterian Church",
    "04-08": "Cary First Christian Church",
    "04-09": "Weatherstone Elementary School",
    "04-10": "Laurel Park Elementary School",
    "04-11": "Herbert C Young Community Center",
    "04-12": "Adams Elementary School",
    "04-13": "Devoted City Church",
    "04-14": "Bethel Baptist Cary",
    "04-15": "Good Shepherd United Church Of Christ",
    "04-16": "Iglesia Cristiana De Cary",
    "04-17": "Cary Fire Station #1",
    "04-18": "Cary Academy",
    "04-19": "Cary Senior Center",
    "04-20": "Sha'Arei Shalom Congregation",
    "04-21": "West Cary Middle School",
    "05-01": "Morrisville Elementary School",
    "05-03": "Chandelier Wedding And Event Venue",
    "05-05": "Brier Creek Community Center",
    "05-06": "Carpenter Elementary School",
    "05-08": "Hindu Society Of North Carolina",
    "05-09": "Cedar Fork Community Center",
    "05-10": "Parkside Elementary School",
    "06-04": "Hunt Community Center",
    "06-05": "Holly Ridge Middle School",
    "06-06": "Holly Springs Elementary School",
    "06-07": "Triangle Community Church",
    "06-08": "Holly Springs Cultural Center",
    "06-10": "Holly Grove Elementary School",
    "06-11": "Wake County Firearms Education And Training Center",
    "06-12": "Oakview Elementary School",
    "07-01": "St. Giles Presbyterian Church",
    "07-02": "Jeffreys Grove Elementary School",
    "07-03": "Sanderson High School",
    "07-04": "Lynn Road Elementary School",
    "07-05": "North Regional Library",
    "07-06": "Lead Mine Elementary School",
    "07-07": "Good Shepherd Lutheran Church",
    "07-09": "Benson Memorial United Methodist Church",
    "07-10": "Pilgrim Presbyterian Church",
    "07-11": "Greystone Baptist Church",
    "07-12": "Unity Of The Triangle",
    "07-13": "Imago Dei Church",
    "08-02": "Southbridge Fellowship",
    "08-03": "Sycamore Creek Elementary",
    "08-04": "Soapstone United Methodist Church",
    "08-05": "North Raleigh Presbyterian Church",
    "08-06": "Lake Lynn Community Center",
    "08-07": "Wood Valley Swim And Racquet Club",
    "08-08": "Durham Highway Fire Station #1",
    "08-09": "Hilburn Drive Academy",
    "08-10": "Leesville Road High School",
    "08-11": "Long Lake Clubhouse",
    "09-01": "Riley Hill Baptist Church",
    "09-02": "Zebulon Community Center",
    "09-03": "Wake County Eastern Regional Center",
    "10-01": "East Wake High School",
    "10-02": "Wendell Middle School",
    "10-03": "Carver Elementary School",
    "10-05": "Good Hope Baptist Church",
    "10-06": "Lake Myra Elementary School",
    "11-01": "Lincolnville AME Church",
    "11-02": "St. Paul's Christian Church",
    "12-02": "Fuquay Varina Community Center",
    "12-04": "Willow Springs Elementary School",
    "12-06": "Wake County Southern Regional Center",
    "12-07": "Banks Road Elementary",
    "12-08": "St. Augusta Missionary Baptist Church",
    "12-09": "Fuquay-Varina High School",
    "12-10": "West Lake Middle School",
    "12-11": "Hilltop Needmore Town Park And Preserve",
    "12-12": "Ballentine Elementary School",
    "12-13": "South Lakes Elementary School",
    "13-02": "Durant Road Middle School",
    "13-05": "Rivertree Church",
    "13-06": "Durant Road Elementary School",
    "13-07": "Fox Road Boys & Girls Club",
    "13-08": "Fox Road Elementary School",
    "13-09": "Wildwood Forest Elementary School",
    "13-10": "Bedford At Falls River Clubhouse",
    "13-11": "The Greenway Club At Falls River",
    "13-12": "Saint Matthew Baptist Church",
    "13-13": "River Bend Middle School",
    "14-01": "Olive Grove Baptist Church",
    "14-02": "Stony Hill Baptist Church",
    "15-01": "Juniper Level Missionary Baptist Church",
    "15-02": "Vance Elementary",
    "15-03": "Beech Bluff County Park",
    "15-04": "Rand Road Elementary School",
    "16-01": "Springfield Baptist Church",
    "16-02": "Creech Road Elementary School",
    "16-03": "Garner Advent Christian Church",
    "16-04": "Aversboro Elementary School",
    "16-05": "Smith Elementary School",
    "16-06": "Southeast Regional Library",
    "16-07": "Heather Hills Clubhouse",
    "16-09": "South Garner High School",
    "16-10": "Barwell Road Community Center",
    "16-11": "East Garner Elementary School",
    "17-01": "Wilburn Elementary",
    "17-02": "Knightdale Elementary School",
    "17-03": "New Hope Collaborative",
    "17-05": "Beacon Baptist Church",
    "17-06": "New Restoration Outreach Community Center",
    "17-07": "Rogers Lane Elementary School",
    "17-09": "Abundant Life Christian Center",
    "17-10": "St. James United Methodist Church",
    "17-11": "Trinity Presbyterian Church",
    "17-12": "Hodge Road Elementary School",
    "17-13": "Green Pines Baptist Church",
    "17-15": "Knightdale High School",
    "17-16": "East Regional Library",
    "17-17": "Wake Chapel Church",
    "18-01": "Centennial Campus Magnet Middle School",
    "18-02": "Fairview Baptist Church",
    "18-03": "Piney Plain Christian Church",
    "18-04": "Yates Mill Elementary",
    "18-05": "Oak Grove Elementary School",
    "18-06": "Dillard Drive Elementary School",
    "18-07": "Mid-Way Baptist Church",
    "18-08": "South Hills Baptist Church",
    "19-03": "Wake Forest Church Of God",
    "19-05": "Wake Forest Presbyterian Church",
    "19-07": "J B Flaherty Park Community Center",
    "19-09": "New Bethel Baptist Church",
    "19-11": "Wake Forest Community House",
    "19-13": "Wakefield Middle School",
    "19-14": "North Forest Pines Elementary School",
    "19-15": "North Wake College And Career Academy",
    "19-16": "Harris Creek Elementary School",
    "19-17": "Wake Cross Roads Baptist Church",
    "19-18": "Jones Dairy Elementary School",
    "19-20": "Richland Creek Community Church",
    "19-21": "Rolesville Middle School",
    "19-22": "Northern Regional Center",
    "19-23": "Heritage Middle School",
    "19-24": "Hope Lutheran Church",
    "19-25": "Sanford Creek Elementary School",
    "20-01": "Lufkin Road Middle School",
    "20-03": "John M Brown Community Center",
    "20-04": "Davis Drive Middle School",
    "20-05": "Penny Road Elementary School",
    "20-06A": "Scotts Ridge Elementary School",
    "20-06B": "Olive Chapel Elementary School",
    "20-08": "Baucom Elementary School",
    "20-09": "St. Andrew The Apostle Catholic Church",
    "20-10": "Cary Fire Station #5",
    "20-11": "Tmsa High School",
    "20-12": "Green Level High School",
    "20-15": "Alston Ridge Elementary School",
    "20-17": "Highcroft Drive Elementary School",
    "20-18": "Panther Creek High School",
    "20-19": "Mills Park Elementary School",
    "20-20": "White Oak Elementary School"
  });

  // Remaining map codes verified against NCSBE November 2026 polling-place data.
  // Preserve community precinct names where the code already names the community.
  Object.assign(counties.GUILFORD ||= {}, {
    "G42A": "Faith Presbyterian Church (PCUSA)",
    "G42B": "Friends Homes at Guilford"
  });
  Object.assign(counties.ORANGE ||= {}, {
    "ENO": "Eno",
    "UNC": "UNC Sonja Haynes Stone Center"
  });
  Object.assign(counties.SWAIN ||= {}, {
    "ALARKA": "Alarka",
    "ALMOND": "Almond"
  });
  Object.assign(counties.DARE ||= {}, {
    "AVON": "Avon",
    "DUCK": "Duck"
  });
  Object.assign(counties.MADISON ||= {}, {
    "LAUREL": "Laurel",
    "WALNUT": "Walnut"
  });
  Object.assign(counties.PERQUIMANS ||= {}, {
    "BETHEL": "Bethel"
  });
  Object.assign(counties.MCDOWELL ||= {}, {
    "NEBO": "Nebo"
  });

  // Shortened names with meanings specific to these venues or precincts.
  // https://www.newlynstreetumc.org/
  counties.GUILFORD.G19 = 'Newlyn Street United Methodist Church';
  // https://stokescountygis.com/server/rest/services/Baselayers/MapServer/layers
  Object.assign(counties.STOKES ||= {}, { '140': 'Wilson Store' });
  // https://martinms.wcpss.net/our-school/about-us
  counties.WAKE['01-33'] = 'Martin Gifted and Talented Magnet Middle School';

  // Institution names verified on their official sites.
  // https://www.warren-wilson.edu/about/conferences-events/event-spaces/
  Object.assign(counties.BUNCOMBE ||= {}, {
    '66.1': 'Swannanoa 3 - Warren Wilson College - Kittredge Theatre'
  });
  // https://www.forsyth.cc/library/carver/
  // https://www.wsfcs.k12.nc.us/page/wsfcs-contact-us/
  Object.assign(counties.FORSYTH, {
    '304': 'Forsyth Technical Community College Mazie Woodruff Center',
    '604': 'Winston-Salem/Forsyth County Schools Administration Building'
  });
  // https://www.gtcc.edu/_files/about/GTCC_EconomicImpact_MainReport_1718.pdf
  counties.GUILFORD.FR4 = 'GTCC Caesar Cone II Aviation Building';

  // County-specific polling sites verified against the congregations or their denominations.
  // Apply these after title casing to preserve PCA, EPC, and PCUSA exactly.
  const denominationOverrides = {
    BUNCOMBE: {
      '06.1': 'Trinity Presbyterian Church (PCA)',
      '07.1': 'Kenilworth Presbyterian Church (PCUSA)',
      '28.1': 'Covenant Reformed Presbyterian Church (PCA)',
      '29.2': 'New Hope Presbyterian Church (PCUSA)'
    },
    FORSYTH: {
      '033': 'St. Andrews Presbyterian Church (PCUSA)',
      '052': 'Clemmons Presbyterian Church (PCUSA)'
    },
    GUILFORD: {
      FR2: 'Jamestown Presbyterian Church (PCUSA)',
      G34: 'Westminster Presbyterian Church (PCUSA)',
      G47: 'Glenwood Presbyterian Church (PCUSA)',
      H15: 'Forest Hills Presbyterian Church (PCUSA)',
      JAM2: 'Friendly Hills Church (PCA)',
      JAM3: 'Sedgefield Presbyterian Church (PCUSA)',
      JEF4: 'Alamance Presbyterian Church (PCUSA)',
      NCLAY1: 'Community in Christ Presbyterian Church (PCUSA)'
    },
    'NEW HANOVER': {
      W30: 'Cape Fear Presbyterian Church (PCUSA)'
    },
    UNION: {
      '006': 'Benton Heights Presbyterian Church (EPC)',
      '012': 'Bethlehem Presbyterian Church (EPC)',
      '017B': 'Siler Presbyterian Church (EPC)'
    }
  };
  // PCUSA congregations verified in the Charlotte presbytery and PCUSA directories.
  // https://www.presbyofcharlotte.org/churches/
  // https://pcusa.org/congregation/faith-church-greensboro-nc
  // https://pcusa.org/congregation/wake-forest-church-wake-forest-nc
  // ECO affiliations, including Second (Kannapolis), Bethel and Westminster (Charlotte).
  // https://eco-pres.org/presbyteries/north-carolina-presbytery/
  // https://bethellkn.org/about/
  // EPC, PCA, OPC and ARP affiliations verified with the church or presbytery.
  // https://carolinasepc.org/wp-content/uploads/2025/09/10th-PCC-Packet.pdf
  // https://www.fellowshipofchrist.org/governance
  // https://cdn.christcovenant.org/wp-content/uploads/2025/07/17135004/2025-0720-Weekly-Prayer-Guide-1.pdf
  // https://www.sermonaudio.com/broadcasters/pilgrimopc/
  // https://www.backcreekchurch.org/missions
  Object.assign(denominationOverrides.CABARRUS ||= {}, {
    "03-00": "Gilwood Presbyterian Church (PCUSA)",
    "04-09": "Covenant Presbyterian Church (PCUSA)",
    "04-12": "Second Presbyterian Church (ECO)"
  });
  Object.assign(denominationOverrides.MECKLENBURG ||= {}, {
    "100": "Good Shepherd Presbyterian Church (PCUSA)",
    "132": "Newell Presbyterian Church (PCUSA)",
    "150": "Cooks Memorial Presbyterian Church (PCUSA)",
    "208": "Bethel Presbyterian Church (ECO)",
    "217": "Christ Covenant Church (PCA)",
    "221": "Philadelphia Presbyterian Church (PCUSA)",
    "224": "Garden Memorial Presbyterian Church (EPC)",
    "232": "South Mecklenburg Presbyterian Church (PCUSA)",
    "243": "Steele Creek Presbyterian Church At Pleasant Hill (PCUSA)",
    "005": "Third Presbyterian Church (PCUSA)",
    "006": "Amity Presbyterian Church (PCUSA)",
    "009": "Covenant Presbyterian Church (PCUSA)",
    "020": "Avondale Presbyterian Church (PCUSA)",
    "057": "Sharon Presbyterian Church (PCUSA)",
    "064": "Ben Salem Presbyterian Church (PCUSA)",
    "065": "Sardis Presbyterian Church (PCUSA)",
    "072": "Carmel Presbyterian Church (PCUSA)",
    "091": "Providence Presbyterian Church (PCUSA)",
    "092": "Quail Hollow Presbyterian Church (PCUSA)",
    "001": "Westminster Presbyterian Church (ECO)",
    "204.1": "Back Creek Presbyterian Church (ARP)"
  });
  Object.assign(denominationOverrides.WAKE ||= {}, {
    "01-05": "White Memorial Presbyterian Church (PCUSA)",
    "01-10": "Westminster Presbyterian Church (PCUSA)",
    "01-37": "Hudson Memorial Presbyterian Church (PCUSA)",
    "01-48": "Western Boulevard Presbyterian Church (PCUSA)",
    "04-01": "Cary Presbyterian Church (PCUSA)",
    "07-01": "St. Giles Presbyterian Church (PCUSA)",
    "08-05": "North Raleigh Presbyterian Church (PCUSA)",
    "17-11": "Trinity Presbyterian Church (PCUSA)",
    "19-05": "Wake Forest Presbyterian Church (PCUSA)",
    "04-07": "Fellowship of Christ Presbyterian Church (EPC)",
    "07-10": "Pilgrim Presbyterian Church (OPC)"
  });
  Object.assign(denominationOverrides.GUILFORD ||= {}, {
    "G42A": "Faith Presbyterian Church (PCUSA)"
  });

  // PCA Korean Southeastern Presbytery lists the church at 701 Scaleybark Road.
  // https://www.pca-ksep.org/4436854924---churches.html
  denominationOverrides.MECKLENBURG['038'] = 'Charlotte Presbyterian Church (PCA)';

  // Lutheran affiliations verified with synod directories and church websites.
  // ELCA roster identifies each congregation by city.
  // https://nclutheran.org/wp-content/uploads/2025/01/2025-01-Jan_Congs-by-Conf.pdf
  // https://thenalc.org/en-us/congregations/
  // https://messiah-nc.org/
  // https://lwmlcarolinas.org/eastern_zone
  // https://www.hopelutheranwf.org/about
  // https://www.lcmc.net/congregation/107464
  // https://www.lcmc.net/congregation/105555
  Object.assign(denominationOverrides.BUNCOMBE ||= {}, {
    "03.1": "St. Marks Lutheran Church (ELCA)",
    "54.2": "Lutheran Church Of The Nativity (ELCA)"
  });
  Object.assign(denominationOverrides.CABARRUS ||= {}, {
    "04-03": "New Hope Lutheran Church (NALC)",
    "06-00": "Cross Of Christ Lutheran Church (NALC)"
  });
  Object.assign(denominationOverrides.FORSYTH ||= {}, {
    "135": "Shiloh Lutheran Church (ELCA)"
  });
  Object.assign(denominationOverrides.GUILFORD ||= {}, {
    "G24": "Christ Lutheran Church (ELCA)",
    "G33": "First Lutheran Church (ELCA)",
    "G60": "Lutheran Church Of Our Father (ELCA)"
  });
  Object.assign(denominationOverrides.MECKLENBURG ||= {}, {
    "103": "Cross And Crown Lutheran Church (ELCA)",
    "112": "Messiah Lutheran Church (LCMS)",
    "229": "Christ The King Lutheran Church (LCMC)",
    "240": "Community In Christ Lutheran Church (ELCA)",
    "049": "St. Luke's Lutheran Church (ELCA)",
    "088": "Living Saviour Lutheran Church (ELCA)"
  });
  Object.assign(denominationOverrides.UNION ||= {}, {
    "003": "St. Luke's Lutheran Church (NALC)",
    "040": "Spirit Of Joy Lutheran Church (LCMC)"
  });
  Object.assign(denominationOverrides.WAKE ||= {}, {
    "01-09": "Our Savior Lutheran Church (LCMS)",
    "04-02": "Christ The King Lutheran Church (ELCA)",
    "07-07": "Good Shepherd Lutheran Church (ELCA)",
    "19-24": "Hope Lutheran Church (LCMS)"
  });

  for (const [county, names] of Object.entries(denominationOverrides)) {
    if (!counties[county]) counties[county] = {};
    Object.assign(counties[county], names);
  }

  return counties;
}

function normalizeAliasNameCandidate(raw) {
  const s = String(raw || '').trim().toUpperCase();
  if (!s) return '';
  const cleaned = s.replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';
  if (/VOTING\s*DISTRICT/i.test(cleaned)) return '';
  if (/^\d+$/.test(cleaned)) return '';
  return cleaned;
}

function collapseRedundantLeadingToken(raw) {
  const cleaned = normalizeAliasNameCandidate(raw);
  if (!cleaned) return '';
  const tokens = cleaned.split(/\s+/).filter(Boolean);
  if (tokens.length < 2) return cleaned;
  const [first, second, ...rest] = tokens;
  if (first.length >= 4 && second.startsWith(first.slice(0, 3))) {
    return [second, ...rest].join(' ').trim();
  }
  return cleaned;
}

function collapseRedundantCodePrefix(nameRaw, codeRaw) {
  // Only for structured seat codes like SH-A / CH-B / M.COVE.
  // Plain word codes (EAST, NORTH, ROSE, CAPE) must not eat their own place names.
  const cleaned = normalizeAliasNameCandidate(nameRaw);
  if (!cleaned) return '';
  const code = normalizeCode(codeRaw);
  if (!/[-.]/.test(code)) return collapseRedundantLeadingToken(cleaned);

  const codeParts = code
    .replace(/\./g, ' ')
    .split(/[^A-Z0-9]+/)
    .filter(Boolean);
  // Tokenize for comparison only; do not rewrite hyphens in the kept display string
  // unless we successfully strip a redundant code prefix.
  const compareTokens = cleaned
    .replace(/\./g, ' ')
    .replace(/-/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (codeParts.length && compareTokens.length > codeParts.length) {
    let matches = true;
    for (let i = 0; i < codeParts.length; i += 1) {
      if (compareTokens[i] !== codeParts[i]) {
        matches = false;
        break;
      }
    }
    if (matches) {
      const rest = compareTokens.slice(codeParts.length).join(' ').trim();
      if (rest) return collapseRedundantLeadingToken(rest);
    }
  }
  return collapseRedundantLeadingToken(cleaned);
}

function isCodeLikeToken(raw) {
  const s = String(raw || '').trim().toUpperCase();
  if (!s) return true;
  const compact = s.replace(/[^A-Z0-9]/g, '');
  if (!compact) return true;
  // Alias keys that include digits are almost always codes, not names (EH1, 0001, 00CRDM).
  if (/[0-9]/.test(compact)) return true;
  // Short all-letter tokens are usually precinct codes (CRDM, BCK), not display names.
  if (compact.length <= 4 && /^[A-Z]+$/.test(compact)) return true;
  return false;
}

function normalizeCounty(raw) {
  return String(raw || '').trim().toUpperCase();
}

function normalizeCode(raw) {
  return String(raw || '').trim().toUpperCase();
}

function collectDisplayCodes(votingGeoJsonPayload) {
  const features = Array.isArray(votingGeoJsonPayload?.features) ? votingGeoJsonPayload.features : [];
  const out = new Map();
  for (const feature of features) {
    const props = feature?.properties || {};
    const county = normalizeCounty(props.county_nam);
    const code = normalizeCode(props.prec_id);
    if (!county || !code) continue;
    if (!out.has(county)) out.set(county, new Set());
    out.get(county).add(code);
  }
  return out;
}

function pruneToDisplayCodes(counties, displayCodesByCounty) {
  const out = {};
  for (const [county, codeMap] of Object.entries(counties || {})) {
    const allowedCodes = displayCodesByCounty.get(normalizeCounty(county));
    if (!allowedCodes || !codeMap || typeof codeMap !== 'object') continue;
    const kept = {};
    for (const [code, name] of Object.entries(codeMap)) {
      const normalizedCode = normalizeCode(code);
      if (allowedCodes.has(normalizedCode)) {
        kept[normalizedCode] = name;
      }
    }
    if (Object.keys(kept).length) out[county] = kept;
  }
  return out;
}

function cleanCountySpecificLabels(counties) {
  for (const labels of Object.values(counties)) {
    for (const [code, name] of Object.entries(labels)) {
      labels[code] = expandPrecinctNameAbbreviations(name);
    }
  }
  const davidson = counties?.DAVIDSON;
  if (!davidson || typeof davidson !== 'object') return counties;
  for (const [code, rawName] of Object.entries(davidson)) {
    const name = String(rawName || '').trim();
    const escapedCode = String(code || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const cleaned = name.replace(new RegExp(`\\s+${escapedCode}$`, 'i'), '').trim();
    if (cleaned) davidson[code] = cleaned;
  }
  return counties;
}

function sortCountyCodeMap(counties) {
  const sorted = {};
  for (const county of Object.keys(counties || {}).sort((a, b) => a.localeCompare(b))) {
    const codeMap = counties[county] || {};
    const sortedCodes = {};
    for (const code of Object.keys(codeMap).sort((a, b) => a.localeCompare(b))) {
      sortedCodes[code] = codeMap[code];
    }
    sorted[county] = sortedCodes;
  }
  return sorted;
}

function stableStringify(value, level = 0) {
  const pad = '  '.repeat(level);
  const childPad = '  '.repeat(level + 1);
  if (Array.isArray(value)) {
    if (!value.length) return '[]';
    return `[\n${value.map(item => `${childPad}${stableStringify(item, level + 1)}`).join(',\n')}\n${pad}]`;
  }
  if (value && typeof value === 'object') {
    const keys = Object.keys(value).sort((a, b) => a.localeCompare(b));
    if (!keys.length) return '{}';
    return `{\n${keys.map(key => `${childPad}${JSON.stringify(key)}: ${stableStringify(value[key], level + 1)}`).join(',\n')}\n${pad}}`;
  }
  return JSON.stringify(value);
}

function stringifyFriendlyPayload(payload) {
  return `{
  "version": ${JSON.stringify(payload.version)},
  "generated_at": ${JSON.stringify(payload.generated_at)},
  "generated_from": ${stableStringify(payload.generated_from, 1)},
  "counties": ${stableStringify(payload.counties, 1)}
}
`;
}

function normalizeDirectGeoName(raw) {
  const s = String(raw || '').trim().toUpperCase();
  if (!s) return '';
  const cleaned = s
    .replace(/VOTING\s*DISTRICT/gi, ' ')
    .replace(/[_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  if (/^\d+$/.test(cleaned)) return '';
  return cleaned;
}

function shouldUseDirectName(raw, codeRaw) {
  const name = normalizeDirectGeoName(raw);
  const code = normalizeCode(codeRaw);
  if (!name || !code) return false;
  const nameCompact = name.replace(/[^A-Z0-9]/g, '');
  const codeCompact = code.replace(/[^A-Z0-9]/g, '');
  if (!nameCompact || !codeCompact) return false;
  if (nameCompact === codeCompact) return false;
  const letters = (name.match(/[A-Z]/g) || []).length;
  if (!letters) return false;
  if (!/[0-9]/.test(nameCompact)) return letters >= 3;
  if (/[\/\s-]/.test(name)) return true;
  return !isCodeLikeToken(name);
}

function mergeGeoJsonNames(out, votingGeoJsonPayload) {
  const features = Array.isArray(votingGeoJsonPayload?.features) ? votingGeoJsonPayload.features : [];
  for (const feature of features) {
    const props = feature?.properties || {};
    const county = normalizeCounty(props.county_nam);
    const code = normalizeCode(props.prec_id);
    const enrDesc = normalizeDirectGeoName(props.enr_desc);
    if (!county || !code || !shouldUseDirectName(enrDesc, code)) continue;
    if (!out[county]) out[county] = {};
    const perCounty = new Map(Object.entries(out[county]));
    setBestNameForCode(perCounty, code, enrDesc);
    out[county] = Object.fromEntries(
      Array.from(perCounty.entries(), ([precinctCode, name]) => [precinctCode, formatDisplayName(name)])
    );
  }
  return out;
}

function scoreNameCandidate(raw) {
  const s = normalizeAliasNameCandidate(raw);
  if (!s) return -1e9;
  const letters = (s.match(/[A-Z]/g) || []).length;
  const digits = (s.match(/[0-9]/g) || []).length;
  const spaces = (s.match(/\s/g) || []).length;
  let score = 0;
  score += letters * 2.2;
  score -= digits * 3.5;
  // Prefer real spaced place names over code-glued smash tokens (SESHELBYEAST).
  score += spaces * 6.0;
  score += Math.min(24, s.length);
  // Prefer dotted initials (H.J.) over spaced single letters (H J).
  score += ((s.match(/\b[A-Z]\.[A-Z]\./g) || []).length) * 10;
  score -= ((s.match(/\b[A-Z]\s+[A-Z]\b/g) || []).length) * 5;
  if (/VOTING\s*DISTRICT/i.test(s)) score -= 1000;
  if (/^(EARLY|ABSENTEE|PROVISIONAL|ONE\s+STOP|MAIL)/i.test(s)) score -= 20;
  if (!spaces && letters >= 10) score -= 8;
  return score;
}

function splitCompactDirectionName(raw) {
  const s = String(raw || '').trim().toUpperCase().replace(/[^A-Z0-9]+/g, '');
  if (!s) return '';
  const m = s.match(/^(.*?)(NORTH|SOUTH|EAST|WEST|CENTRAL)$/);
  if (!m || !m[1] || m[1].length < 3) return s;
  const full = s.toLowerCase();
  if (['northeast', 'northwest', 'southeast', 'southwest'].includes(full)) return s;
  return `${m[1]} ${m[2]}`;
}

function extractNameFromAlias(aliasRaw, codeRaw) {
  const alias = String(aliasRaw || '').trim().toUpperCase();
  const code = String(codeRaw || '').trim().toUpperCase();
  if (!alias || !code) return '';
  if (alias === code) return '';

  const codeCompact = code.replace(/[^A-Z0-9]/g, '');
  const aliasCompact = alias.replace(/[^A-Z0-9]/g, '');

  let rest = '';
  if (alias.startsWith(code)) {
    const after = alias.slice(code.length);
    // Require an explicit separator after the code. Otherwise short codes like
    // "W"/"SC"/"PR" eat the start of real place names (Wittenburg, Scuppernong).
    if (/^[\s_-]+/.test(after)) {
      rest = after.replace(/^[_\s-]+/, '').trim();
    }
  }
  if (
    !rest &&
    codeCompact.length >= 2 &&
    aliasCompact.startsWith(codeCompact) &&
    aliasCompact.length > codeCompact.length + 2
  ) {
    const remainder = aliasCompact.slice(codeCompact.length);
    // Compact smash keys only (SESHELBYEAST), not place names that share a letter prefix.
    if (/(NORTH|SOUTH|EAST|WEST|CENTRAL)$/.test(remainder) && remainder.length >= 5) {
      rest = splitCompactDirectionName(remainder);
    }
  }
  if (!rest) return '';
  rest = rest.replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!rest) return '';
  if (/VOTING\s*DISTRICT/i.test(rest)) return '';

  const restCompact = rest.replace(/[^A-Z0-9]/g, '');
  if (restCompact === codeCompact) return '';
  if (restCompact.endsWith(codeCompact) && restCompact.length <= codeCompact.length + 2) return '';

  // Avoid returning another compact code token. Allow digits/spaces in real names (e.g. "LEXINGTON 1 22").
  if (!/\s/.test(rest)) {
    const compactOnly = rest.replace(/[^A-Z0-9]/g, '');
    if (compactOnly.length <= 6 && /^[A-Z0-9]+$/.test(compactOnly)) return '';
    // Last chance: SHELBYEAST -> SHELBY EAST
    const split = splitCompactDirectionName(compactOnly);
    if (split && /\s/.test(split)) rest = split;
  }
  const cleaned = normalizeAliasNameCandidate(rest);
  if (!cleaned) return '';
  return cleaned;
}

function setBestNameForCode(perCounty, code, nameCandidate) {
  if (!perCounty || !code || !nameCandidate) return;
  const cand = collapseRedundantCodePrefix(nameCandidate, code);
  if (!cand) return;
  const prev = perCounty.get(code) || '';
  if (!prev) {
    perCounty.set(code, cand);
    return;
  }
  const prevNorm = collapseRedundantCodePrefix(prev, code) || prev;
  const prevScore = scoreNameCandidate(prevNorm);
  const candScore = scoreNameCandidate(cand);
  // Prefer the cleaned form when an older value still carries a redundant code prefix.
  const prevCompact = prevNorm.replace(/[^A-Z0-9]/g, '');
  const candCompact = cand.replace(/[^A-Z0-9]/g, '');
  if (candCompact === prevCompact && cand.length <= prevNorm.length && candScore + 1e-6 >= prevScore) {
    perCounty.set(code, cand);
    return;
  }
  if (candScore > prevScore + 1e-6) {
    perCounty.set(code, cand);
    return;
  }
  if (Math.abs(candScore - prevScore) < 1e-6 && cand.length > prevNorm.length) {
    perCounty.set(code, cand);
  }
}

function buildFriendlyNamesIndex(aliasIndexPayload) {
  const counties = aliasIndexPayload?.counties || {};
  const out = {};

  for (const [countyRaw, aliasObj] of Object.entries(counties)) {
    if (!aliasObj || typeof aliasObj !== 'object') continue;
    const perCounty = new Map();

    for (const [aliasRaw, codesRaw] of Object.entries(aliasObj)) {
      const alias = String(aliasRaw || '').trim().toUpperCase();
      const codes = Array.isArray(codesRaw)
        ? Array.from(new Set(codesRaw.map(v => String(v || '').trim().toUpperCase()).filter(Boolean)))
        : [];
      if (!alias || !codes.length) continue;

      for (const code of codes) {
        const extracted = extractNameFromAlias(alias, code);
        if (extracted) {
          setBestNameForCode(perCounty, code, extracted);
          continue;
        }
        // Only treat an alias key as a "name-only" label when it *doesn't* start with the code token.
        // This avoids bad picks like "ANTI 00ANTI" becoming a "name" for code "ANTI".
        if (codes.length === 1 && !isCodeLikeToken(alias) && !alias.startsWith(String(code || '').trim().toUpperCase())) {
          setBestNameForCode(perCounty, code, alias);
        }
      }
    }

    if (!perCounty.size) continue;
    const outCounty = {};
    for (const [code, name] of perCounty.entries()) {
      outCounty[code] = formatDisplayName(name);
    }
    out[countyRaw] = outCounty;
  }

  return applyManualOverrides(out);
}

function main() {
  const repoRoot = path.resolve(__dirname, '..');
  const inputPath = process.argv[2]
    ? path.resolve(process.argv[2])
    : path.join(repoRoot, 'data', 'precinct_alias_index.json');
  const votingGeoJsonPath = process.argv[4]
    ? path.resolve(process.argv[4])
    : path.join(repoRoot, 'data', '2026Voting_Precincts.geojson');
  const outputPath = process.argv[3]
    ? path.resolve(process.argv[3])
    : path.join(repoRoot, 'data', 'precinct_friendly_names.json');

  const payload = JSON.parse(fs.readFileSync(inputPath, 'utf8'));
  const votingGeoJson = JSON.parse(fs.readFileSync(votingGeoJsonPath, 'utf8'));
  const displayCodesByCounty = collectDisplayCodes(votingGeoJson);
  const counties = sortCountyCodeMap(
    cleanCountySpecificLabels(
      pruneToDisplayCodes(
        applyManualOverrides(mergeGeoJsonNames(buildFriendlyNamesIndex(payload), votingGeoJson)),
        displayCodesByCounty
      )
    )
  );
  const out = {
    version: 1,
    generated_at: new Date().toISOString(),
    generated_from: [
      path.relative(repoRoot, inputPath).replace(/\\/g, '/'),
      path.relative(repoRoot, votingGeoJsonPath).replace(/\\/g, '/')
    ],
    counties
  };

  fs.writeFileSync(outputPath, stringifyFriendlyPayload(out), 'utf8');
  console.log(`Wrote ${Object.keys(counties).length} counties -> ${path.relative(repoRoot, outputPath)}`);
}

if (require.main === module) main();
