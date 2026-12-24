/**
 * ============================================================================
 * NEET CBT PRACTICE PORTAL v2 — OFFICIAL NEET 2027 SYLLABUS CATALOG (Part 1/8)
 * ============================================================================
 * Single source of truth for all 83 NMC NEET 2027 chapters:
 *   - Physics   : 29 Chapters (PHY01 - PHY29)
 *   - Chemistry : 22 Chapters (CHE01 - CHE22)
 *   - Biology   : 32 Chapters (BIO01 - BIO32)
 *
 * Strictly immutable in-RAM catalog (zero storage, zero network calls).
 * Chapter IDs match backend/Code.gs (Part 2) 1-to-1.
 * ============================================================================
 */

'use strict';

(function (global) {
  const SUBJECT_ORDER = Object.freeze(['Physics', 'Chemistry', 'Biology']);

  const SUBJECT_META = Object.freeze({
    Physics: Object.freeze({
      key: 'Physics',
      shortCode: 'PHY',
      bankSheet: 'Bank_Physics',
      chapterCount: 29
    }),
    Chemistry: Object.freeze({
      key: 'Chemistry',
      shortCode: 'CHE',
      bankSheet: 'Bank_Chemistry',
      chapterCount: 22
    }),
    Biology: Object.freeze({
      key: 'Biology',
      shortCode: 'BIO',
      bankSheet: 'Bank_Biology',
      chapterCount: 32
    })
  });

  /**
   * Complete 83-Chapter NMC NEET 2027 Syllabus Definition.
   * Each entry is deep-frozen so no runtime code can mutate official chapters.
   */
  const RAW_CHAPTERS = [
    // ========================================================================
    // PHYSICS — 29 CHAPTERS (20 NMC Units)
    // ========================================================================
    {
      id: 'PHY01',
      subject: 'Physics',
      branch: 'Mechanics',
      classLevel: '11',
      unit: 'Unit 1: Physics and Measurement',
      name: 'Units and Measurements',
      aliases: ['dimensions', 'dimensional analysis', 'errors', 'significant figures', 'vernier', 'screw gauge']
    },
    {
      id: 'PHY02',
      subject: 'Physics',
      branch: 'Mechanics',
      classLevel: '11',
      unit: 'Unit 2: Kinematics',
      name: 'Motion in a Straight Line',
      aliases: ['1d motion', 'kinematics', 'velocity', 'acceleration', 'graphs', 'relative motion']
    },
    {
      id: 'PHY03',
      subject: 'Physics',
      branch: 'Mechanics',
      classLevel: '11',
      unit: 'Unit 2: Kinematics',
      name: 'Motion in a Plane',
      aliases: ['2d motion', 'vectors', 'projectile motion', 'uniform circular motion', 'kinematics']
    },
    {
      id: 'PHY04',
      subject: 'Physics',
      branch: 'Mechanics',
      classLevel: '11',
      unit: 'Unit 3: Laws of Motion',
      name: 'Laws of Motion',
      aliases: ['nlm', 'newton', 'friction', 'circular dynamics', 'banking of roads', 'impulse', 'momentum']
    },
    {
      id: 'PHY05',
      subject: 'Physics',
      branch: 'Mechanics',
      classLevel: '11',
      unit: 'Unit 4: Work, Energy and Power',
      name: 'Work, Energy and Power',
      aliases: ['wep', 'collisions', 'vertical circle', 'work energy theorem', 'conservative forces']
    },
    {
      id: 'PHY06',
      subject: 'Physics',
      branch: 'Mechanics',
      classLevel: '11',
      unit: 'Unit 5: Rotational Motion',
      name: 'System of Particles and Rotational Motion',
      aliases: ['com', 'centre of mass', 'torque', 'moment of inertia', 'angular momentum', 'rolling']
    },
    {
      id: 'PHY07',
      subject: 'Physics',
      branch: 'Mechanics',
      classLevel: '11',
      unit: 'Unit 6: Gravitation',
      name: 'Gravitation',
      aliases: ['kepler', 'escape velocity', 'orbital velocity', 'satellites', 'gravitational potential']
    },
    {
      id: 'PHY08',
      subject: 'Physics',
      branch: 'Properties of Matter',
      classLevel: '11',
      unit: 'Unit 7: Properties of Solids and Liquids',
      name: 'Mechanical Properties of Solids',
      aliases: ['elasticity', 'hookes law', 'young modulus', 'stress', 'strain', 'bulk modulus']
    },
    {
      id: 'PHY09',
      subject: 'Physics',
      branch: 'Properties of Matter',
      classLevel: '11',
      unit: 'Unit 7: Properties of Solids and Liquids',
      name: 'Mechanical Properties of Fluids',
      aliases: ['fluid mechanics', 'bernoulli', 'pascal', 'viscosity', 'stokes law', 'surface tension', 'capillarity']
    },
    {
      id: 'PHY10',
      subject: 'Physics',
      branch: 'Thermal Physics',
      classLevel: '11',
      unit: 'Unit 7: Properties of Solids and Liquids',
      name: 'Thermal Properties of Matter',
      aliases: ['calorimetry', 'thermal expansion', 'heat transfer', 'conduction', 'radiation', 'stefan', 'wien']
    },
    {
      id: 'PHY11',
      subject: 'Physics',
      branch: 'Thermal Physics',
      classLevel: '11',
      unit: 'Unit 8: Thermodynamics',
      name: 'Thermodynamics (Physics)',
      aliases: ['first law', 'second law', 'isothermal', 'adiabatic', 'carnot', 'pv diagram', 'heat engine']
    },
    {
      id: 'PHY12',
      subject: 'Physics',
      branch: 'Thermal Physics',
      classLevel: '11',
      unit: 'Unit 9: Kinetic Theory of Gases',
      name: 'Kinetic Theory of Gases',
      aliases: ['ktg', 'rms speed', 'degrees of freedom', 'equipartition', 'mean free path', 'ideal gas']
    },
    {
      id: 'PHY13',
      subject: 'Physics',
      branch: 'Oscillations & Waves',
      classLevel: '11',
      unit: 'Unit 10: Oscillations and Waves',
      name: 'Oscillations',
      aliases: ['shm', 'simple harmonic motion', 'pendulum', 'spring block']
    },
    {
      id: 'PHY14',
      subject: 'Physics',
      branch: 'Oscillations & Waves',
      classLevel: '11',
      unit: 'Unit 10: Oscillations and Waves',
      name: 'Waves',
      aliases: ['sound waves', 'standing waves', 'organ pipe', 'beats', 'superposition', 'string waves']
    },
    {
      id: 'PHY15',
      subject: 'Physics',
      branch: 'Electromagnetism',
      classLevel: '12',
      unit: 'Unit 11: Electrostatics',
      name: 'Electric Charges and Fields',
      aliases: ['electrostatics', 'coulomb', 'gauss law', 'electric dipole', 'electric flux']
    },
    {
      id: 'PHY16',
      subject: 'Physics',
      branch: 'Electromagnetism',
      classLevel: '12',
      unit: 'Unit 11: Electrostatics',
      name: 'Electrostatic Potential and Capacitance',
      aliases: ['capacitor', 'dielectric', 'equipotential', 'electrostatics', 'potential energy']
    },
    {
      id: 'PHY17',
      subject: 'Physics',
      branch: 'Electromagnetism',
      classLevel: '12',
      unit: 'Unit 12: Current Electricity',
      name: 'Current Electricity',
      aliases: ['ohm law', 'kirchhoff', 'wheatstone bridge', 'meter bridge', 'drift velocity', 'cells', 'emf']
    },
    {
      id: 'PHY18',
      subject: 'Physics',
      branch: 'Electromagnetism',
      classLevel: '12',
      unit: 'Unit 13: Magnetic Effects of Current and Magnetism',
      name: 'Moving Charges and Magnetism',
      aliases: ['mec', 'biot savart', 'ampere law', 'lorentz force', 'solenoid', 'galvanometer', 'ammeter', 'voltmeter']
    },
    {
      id: 'PHY19',
      subject: 'Physics',
      branch: 'Electromagnetism',
      classLevel: '12',
      unit: 'Unit 13: Magnetic Effects of Current and Magnetism',
      name: 'Magnetism and Matter',
      aliases: ['bar magnet', 'diamagnetic', 'paramagnetic', 'ferromagnetic', 'magnetic dipole']
    },
    {
      id: 'PHY20',
      subject: 'Physics',
      branch: 'Electromagnetism',
      classLevel: '12',
      unit: 'Unit 14: Electromagnetic Induction and Alternating Currents',
      name: 'Electromagnetic Induction',
      aliases: ['emi', 'faraday', 'lenz law', 'motional emf', 'self inductance', 'mutual inductance']
    },
    {
      id: 'PHY21',
      subject: 'Physics',
      branch: 'Electromagnetism',
      classLevel: '12',
      unit: 'Unit 14: Electromagnetic Induction and Alternating Currents',
      name: 'Alternating Current',
      aliases: ['ac', 'lcr circuit', 'resonance', 'transformer', 'power factor', 'ac generator']
    },
    {
      id: 'PHY22',
      subject: 'Physics',
      branch: 'Electromagnetism',
      classLevel: '12',
      unit: 'Unit 15: Electromagnetic Waves',
      name: 'Electromagnetic Waves',
      aliases: ['em waves', 'emw', 'displacement current', 'em spectrum', 'maxwell']
    },
    {
      id: 'PHY23',
      subject: 'Physics',
      branch: 'Optics',
      classLevel: '12',
      unit: 'Unit 16: Optics',
      name: 'Ray Optics and Optical Instruments',
      aliases: ['mirrors', 'lenses', 'prism', 'tir', 'refraction', 'microscope', 'telescope', 'geometrical optics']
    },
    {
      id: 'PHY24',
      subject: 'Physics',
      branch: 'Optics',
      classLevel: '12',
      unit: 'Unit 16: Optics',
      name: 'Wave Optics',
      aliases: ['ydse', 'interference', 'diffraction', 'polarisation', 'brewster', 'malus', 'huygens']
    },
    {
      id: 'PHY25',
      subject: 'Physics',
      branch: 'Modern Physics',
      classLevel: '12',
      unit: 'Unit 17: Dual Nature of Matter and Radiation',
      name: 'Dual Nature of Radiation and Matter',
      aliases: ['photoelectric effect', 'de broglie', 'einstein equation', 'stopping potential', 'matter waves']
    },
    {
      id: 'PHY26',
      subject: 'Physics',
      branch: 'Modern Physics',
      classLevel: '12',
      unit: 'Unit 18: Atoms and Nuclei',
      name: 'Atoms',
      aliases: ['bohr model', 'rutherford', 'hydrogen spectrum', 'lyman', 'balmer', 'energy levels']
    },
    {
      id: 'PHY27',
      subject: 'Physics',
      branch: 'Modern Physics',
      classLevel: '12',
      unit: 'Unit 18: Atoms and Nuclei',
      name: 'Nuclei',
      aliases: ['binding energy', 'mass defect', 'nuclear fission', 'nuclear fusion', 'nuclear force']
    },
    {
      id: 'PHY28',
      subject: 'Physics',
      branch: 'Modern Physics',
      classLevel: '12',
      unit: 'Unit 19: Electronic Devices',
      name: 'Semiconductor Electronics',
      aliases: ['pn junction', 'diode', 'zener', 'rectifier', 'led', 'photodiode', 'solar cell', 'logic gates']
    },
    {
      id: 'PHY29',
      subject: 'Physics',
      branch: 'Experimental Physics',
      classLevel: '11 & 12',
      unit: 'Unit 20: Experimental Skills',
      name: 'Experimental Skills (Physics)',
      aliases: ['practicals', 'vernier callipers', 'screw gauge', 'resonance tube', 'meter bridge', 'ohm law lab', 'focal length']
    },

    // ========================================================================
    // CHEMISTRY — 22 CHAPTERS (20 NMC Units)
    // ========================================================================
    {
      id: 'CHE01',
      subject: 'Chemistry',
      branch: 'Physical Chemistry',
      classLevel: '11',
      unit: 'Unit 1: Some Basic Concepts in Chemistry',
      name: 'Some Basic Concepts of Chemistry',
      aliases: ['mole concept', 'stoichiometry', 'limiting reagent', 'molarity', 'molality', 'empirical formula']
    },
    {
      id: 'CHE02',
      subject: 'Chemistry',
      branch: 'Physical Chemistry',
      classLevel: '11',
      unit: 'Unit 2: Atomic Structure',
      name: 'Structure of Atom',
      aliases: ['quantum numbers', 'orbitals', 'bohr', 'heisenberg', 'aufbau', 'hund', 'pauli', 'electronic configuration']
    },
    {
      id: 'CHE03',
      subject: 'Chemistry',
      branch: 'Inorganic Chemistry',
      classLevel: '11',
      unit: 'Unit 9: Classification of Elements and Periodicity in Properties',
      name: 'Classification of Elements and Periodicity in Properties',
      aliases: ['periodic table', 'ionisation enthalpy', 'electron gain enthalpy', 'electronegativity', 'atomic radius']
    },
    {
      id: 'CHE04',
      subject: 'Chemistry',
      branch: 'Physical Chemistry',
      classLevel: '11',
      unit: 'Unit 3: Chemical Bonding and Molecular Structure',
      name: 'Chemical Bonding and Molecular Structure',
      aliases: ['vsepr', 'hybridisation', 'mot', 'molecular orbital', 'dipole moment', 'hydrogen bonding', 'fajan']
    },
    {
      id: 'CHE05',
      subject: 'Chemistry',
      branch: 'Physical Chemistry',
      classLevel: '11',
      unit: 'Unit 4: Chemical Thermodynamics',
      name: 'Chemical Thermodynamics',
      aliases: ['enthalpy', 'entropy', 'gibbs energy', 'hess law', 'thermochemistry', 'spontaneity']
    },
    {
      id: 'CHE06',
      subject: 'Chemistry',
      branch: 'Physical Chemistry',
      classLevel: '11',
      unit: 'Unit 6: Equilibrium',
      name: 'Equilibrium',
      aliases: ['chemical equilibrium', 'ionic equilibrium', 'le chatelier', 'ph', 'buffer', 'solubility product', 'ksp']
    },
    {
      id: 'CHE07',
      subject: 'Chemistry',
      branch: 'Physical Chemistry',
      classLevel: '11',
      unit: 'Unit 7: Redox Reactions and Electrochemistry',
      name: 'Redox Reactions',
      aliases: ['oxidation number', 'disproportionation', 'balancing redox', 'oxidising agent', 'reducing agent']
    },
    {
      id: 'CHE08',
      subject: 'Chemistry',
      branch: 'Organic Chemistry',
      classLevel: '11',
      unit: 'Unit 13: Purification and Characterisation of Organic Compounds',
      name: 'Organic Chemistry: Purification & Characterisation',
      aliases: ['chromatography', 'distillation', 'lassaigne test', 'dumas', 'kjeldahl', 'carius', 'qualitative analysis']
    },
    {
      id: 'CHE09',
      subject: 'Chemistry',
      branch: 'Organic Chemistry',
      classLevel: '11',
      unit: 'Unit 14: Some Basic Principles of Organic Chemistry',
      name: 'Organic Chemistry: Some Basic Principles and Techniques (GOC)',
      aliases: ['goc', 'iupac', 'isomerism', 'inductive', 'resonance', 'hyperconjugation', 'carbocation', 'nucleophile', 'electrophile']
    },
    {
      id: 'CHE10',
      subject: 'Chemistry',
      branch: 'Organic Chemistry',
      classLevel: '11',
      unit: 'Unit 15: Hydrocarbons',
      name: 'Hydrocarbons',
      aliases: ['alkanes', 'alkenes', 'alkynes', 'benzene', 'aromatic', 'markovnikov', 'ozonolysis', 'friedel crafts']
    },
    {
      id: 'CHE11',
      subject: 'Chemistry',
      branch: 'Physical Chemistry',
      classLevel: '12',
      unit: 'Unit 5: Solutions',
      name: 'Solutions',
      aliases: ['raoult law', 'henry law', 'colligative properties', 'osmotic pressure', 'vant hoff factor', 'azeotropes']
    },
    {
      id: 'CHE12',
      subject: 'Chemistry',
      branch: 'Physical Chemistry',
      classLevel: '12',
      unit: 'Unit 7: Redox Reactions and Electrochemistry',
      name: 'Electrochemistry',
      aliases: ['nernst equation', 'kohlrausch', 'faraday electrolysis', 'conductance', 'galvanic cell', 'batteries', 'fuel cell']
    },
    {
      id: 'CHE13',
      subject: 'Chemistry',
      branch: 'Physical Chemistry',
      classLevel: '12',
      unit: 'Unit 8: Chemical Kinetics',
      name: 'Chemical Kinetics',
      aliases: ['rate law', 'order', 'molecularity', 'half life', 'first order', 'arrhenius', 'activation energy', 'collision theory']
    },
    {
      id: 'CHE14',
      subject: 'Chemistry',
      branch: 'Inorganic Chemistry',
      classLevel: '11 & 12',
      unit: 'Unit 10: p-Block Elements',
      name: 'The p-Block Elements (Groups 13–18)',
      aliases: ['p block', 'boron', 'carbon', 'nitrogen', 'oxygen', 'halogens', 'noble gases', 'inert pair effect']
    },
    {
      id: 'CHE15',
      subject: 'Chemistry',
      branch: 'Inorganic Chemistry',
      classLevel: '12',
      unit: 'Unit 11: d- and f-Block Elements',
      name: 'The d- and f-Block Elements',
      aliases: ['d block', 'f block', 'transition elements', 'lanthanoid contraction', 'actinoids', 'kmno4', 'k2cr2o7']
    },
    {
      id: 'CHE16',
      subject: 'Chemistry',
      branch: 'Inorganic Chemistry',
      classLevel: '12',
      unit: 'Unit 12: Co-ordination Compounds',
      name: 'Coordination Compounds',
      aliases: ['werner', 'ligands', 'cft', 'crystal field theory', 'vbt', 'isomerism', 'metal carbonyls', 'spectrochemical']
    },
    {
      id: 'CHE17',
      subject: 'Chemistry',
      branch: 'Organic Chemistry',
      classLevel: '12',
      unit: 'Unit 16: Organic Compounds Containing Halogens',
      name: 'Haloalkanes and Haloarenes',
      aliases: ['sn1', 'sn2', 'elimination', 'wurtz', 'finkelstein', 'swarts', 'sandmeyer', 'grignard', 'alkyl halides']
    },
    {
      id: 'CHE18',
      subject: 'Chemistry',
      branch: 'Organic Chemistry',
      classLevel: '12',
      unit: 'Unit 17: Organic Compounds Containing Oxygen',
      name: 'Alcohols, Phenols and Ethers',
      aliases: ['lucas test', 'reimer tiemann', 'kolbe', 'williamson synthesis', 'dehydration', 'cumene']
    },
    {
      id: 'CHE19',
      subject: 'Chemistry',
      branch: 'Organic Chemistry',
      classLevel: '12',
      unit: 'Unit 17: Organic Compounds Containing Oxygen',
      name: 'Aldehydes, Ketones and Carboxylic Acids',
      aliases: ['aldol', 'cannizzaro', 'tollens', 'fehling', 'iodoform', 'clemmensen', 'wolff kishner', 'hvz', 'carbonyl']
    },
    {
      id: 'CHE20',
      subject: 'Chemistry',
      branch: 'Organic Chemistry',
      classLevel: '12',
      unit: 'Unit 18: Organic Compounds Containing Nitrogen',
      name: 'Amines',
      aliases: ['diazonium', 'gabriel phthalimide', 'hoffmann bromamide', 'carbylamine', 'hinsberg', 'aniline', 'basicity']
    },
    {
      id: 'CHE21',
      subject: 'Chemistry',
      branch: 'Organic Chemistry',
      classLevel: '12',
      unit: 'Unit 19: Biomolecules',
      name: 'Biomolecules (Chemistry)',
      aliases: ['carbohydrates', 'glucose', 'fructose', 'amino acids', 'proteins', 'vitamins', 'nucleic acids', 'enzymes']
    },
    {
      id: 'CHE22',
      subject: 'Chemistry',
      branch: 'Practical Chemistry',
      classLevel: '11 & 12',
      unit: 'Unit 20: Principles Related to Practical Chemistry',
      name: 'Principles Related to Practical Chemistry',
      aliases: ['salt analysis', 'cation', 'anion', 'titration', 'mohr salt', 'lyophilic', 'functional group detection']
    },

    // ========================================================================
    // BIOLOGY — 32 CHAPTERS (10 NMC Units — Class 11: 19, Class 12: 13)
    // ========================================================================
    {
      id: 'BIO01',
      subject: 'Biology',
      branch: 'Botany',
      classLevel: '11',
      unit: 'Unit 1: Diversity in Living World',
      name: 'The Living World',
      aliases: ['taxonomy', 'binomial nomenclature', 'systematics', 'taxonomic hierarchy', 'species']
    },
    {
      id: 'BIO02',
      subject: 'Biology',
      branch: 'Botany',
      classLevel: '11',
      unit: 'Unit 1: Diversity in Living World',
      name: 'Biological Classification',
      aliases: ['monera', 'protista', 'fungi', 'viruses', 'viroids', 'prions', 'lichens', 'whittaker', 'five kingdom']
    },
    {
      id: 'BIO03',
      subject: 'Biology',
      branch: 'Botany',
      classLevel: '11',
      unit: 'Unit 1: Diversity in Living World',
      name: 'Plant Kingdom',
      aliases: ['algae', 'bryophytes', 'pteridophytes', 'gymnosperms', 'angiosperms', 'chlorophyceae', 'phaeophyceae', 'rhodophyceae']
    },
    {
      id: 'BIO04',
      subject: 'Biology',
      branch: 'Zoology',
      classLevel: '11',
      unit: 'Unit 1: Diversity in Living World',
      name: 'Animal Kingdom',
      aliases: ['porifera', 'coelenterata', 'platyhelminthes', 'aschelminthes', 'annelida', 'arthropoda', 'mollusca', 'echinodermata', 'chordata']
    },
    {
      id: 'BIO05',
      subject: 'Biology',
      branch: 'Botany',
      classLevel: '11',
      unit: 'Unit 2: Structural Organisation in Animals and Plants',
      name: 'Morphology of Flowering Plants',
      aliases: ['root', 'stem', 'leaf', 'inflorescence', 'flower', 'fruit', 'seed', 'placentation', 'aestivation', 'families', 'malvaceae', 'cruciferae', 'leguminosae', 'compositae', 'graminae']
    },
    {
      id: 'BIO06',
      subject: 'Biology',
      branch: 'Botany',
      classLevel: '11',
      unit: 'Unit 2: Structural Organisation in Animals and Plants',
      name: 'Anatomy of Flowering Plants',
      aliases: ['tissue system', 'epidermal', 'vascular bundles', 'dicot root', 'monocot stem', 'stomata', 'dorsiventral leaf']
    },
    {
      id: 'BIO07',
      subject: 'Biology',
      branch: 'Zoology',
      classLevel: '11',
      unit: 'Unit 2: Structural Organisation in Animals and Plants',
      name: 'Structural Organisation in Animals',
      aliases: ['animal tissues', 'epithelial', 'connective', 'muscular', 'neural', 'frog', 'rana tigrina', 'cockroach']
    },
    {
      id: 'BIO08',
      subject: 'Biology',
      branch: 'Botany',
      classLevel: '11',
      unit: 'Unit 3: Cell Structure and Function',
      name: 'Cell: The Unit of Life',
      aliases: ['cell', 'prokaryotic', 'eukaryotic', 'endomembrane', 'mitochondria', 'plastids', 'ribosomes', 'nucleus', 'cytoskeleton']
    },
    {
      id: 'BIO09',
      subject: 'Biology',
      branch: 'Zoology',
      classLevel: '11',
      unit: 'Unit 3: Cell Structure and Function',
      name: 'Biomolecules (Biology)',
      aliases: ['enzymes', 'amino acids', 'lipids', 'polysaccharides', 'nucleic acids', 'metabolites', 'protein structure', 'km']
    },
    {
      id: 'BIO10',
      subject: 'Biology',
      branch: 'Botany',
      classLevel: '11',
      unit: 'Unit 3: Cell Structure and Function',
      name: 'Cell Cycle and Cell Division',
      aliases: ['mitosis', 'meiosis', 'interphase', 'prophase', 'pachytene', 'crossing over', 'synaptonemal complex', 'chiasmata']
    },
    {
      id: 'BIO11',
      subject: 'Biology',
      branch: 'Botany',
      classLevel: '11',
      unit: 'Unit 4: Plant Physiology',
      name: 'Photosynthesis in Higher Plants',
      aliases: ['light reaction', 'calvin cycle', 'c3', 'c4', 'photorespiration', 'chemiosmosis', 'rubisco', 'kranz anatomy']
    },
    {
      id: 'BIO12',
      subject: 'Biology',
      branch: 'Botany',
      classLevel: '11',
      unit: 'Unit 4: Plant Physiology',
      name: 'Respiration in Plants',
      aliases: ['glycolysis', 'krebs cycle', 'tca', 'ets', 'oxidative phosphorylation', 'fermentation', 'rq', 'respiratory quotient']
    },
    {
      id: 'BIO13',
      subject: 'Biology',
      branch: 'Botany',
      classLevel: '11',
      unit: 'Unit 4: Plant Physiology',
      name: 'Plant Growth and Development',
      aliases: ['pgr', 'auxin', 'gibberellin', 'cytokinin', 'ethylene', 'aba', 'abscisic acid', 'plasticity', 'differentiation']
    },
    {
      id: 'BIO14',
      subject: 'Biology',
      branch: 'Zoology',
      classLevel: '11',
      unit: 'Unit 5: Human Physiology',
      name: 'Breathing and Exchange of Gases',
      aliases: ['respiratory volumes', 'vital capacity', 'oxygen dissociation curve', 'bohr effect', 'alveoli', 'emphysema', 'asthma']
    },
    {
      id: 'BIO15',
      subject: 'Biology',
      branch: 'Zoology',
      classLevel: '11',
      unit: 'Unit 5: Human Physiology',
      name: 'Body Fluids and Circulation',
      aliases: ['blood groups', 'coagulation', 'cardiac cycle', 'ecg', 'double circulation', 'lymph', 'sa node', 'heart']
    },
    {
      id: 'BIO16',
      subject: 'Biology',
      branch: 'Zoology',
      classLevel: '11',
      unit: 'Unit 5: Human Physiology',
      name: 'Excretory Products and their Elimination',
      aliases: ['nephron', 'gfr', 'counter current', 'raas', 'adh', 'anf', 'ureotelic', 'uricotelic', 'dialysis', 'kidney']
    },
    {
      id: 'BIO17',
      subject: 'Biology',
      branch: 'Zoology',
      classLevel: '11',
      unit: 'Unit 5: Human Physiology',
      name: 'Locomotion and Movement',
      aliases: ['sarcomere', 'sliding filament', 'actin', 'myosin', 'skeletal system', 'joints', 'myasthenia gravis', 'osteoporosis']
    },
    {
      id: 'BIO18',
      subject: 'Biology',
      branch: 'Zoology',
      classLevel: '11',
      unit: 'Unit 5: Human Physiology',
      name: 'Neural Control and Coordination',
      aliases: ['neuron', 'action potential', 'synapse', 'cns', 'brain', 'cerebrum', 'hypothalamus', 'limbic system']
    },
    {
      id: 'BIO19',
      subject: 'Biology',
      branch: 'Zoology',
      classLevel: '11',
      unit: 'Unit 5: Human Physiology',
      name: 'Chemical Coordination and Integration',
      aliases: ['endocrine', 'hormones', 'pituitary', 'thyroid', 'adrenal', 'pancreas', 'insulin', 'parathyroid', 'pineal']
    },
    {
      id: 'BIO20',
      subject: 'Biology',
      branch: 'Botany',
      classLevel: '12',
      unit: 'Unit 6: Reproduction',
      name: 'Sexual Reproduction in Flowering Plants',
      aliases: ['microsporogenesis', 'megasporogenesis', 'pollination', 'double fertilisation', 'endosperm', 'embryo', 'apomixis', 'polyembryony']
    },
    {
      id: 'BIO21',
      subject: 'Biology',
      branch: 'Zoology',
      classLevel: '12',
      unit: 'Unit 6: Reproduction',
      name: 'Human Reproduction',
      aliases: ['spermatogenesis', 'oogenesis', 'menstrual cycle', 'fertilisation', 'implantation', 'placenta', 'parturition', 'lactation']
    },
    {
      id: 'BIO22',
      subject: 'Biology',
      branch: 'Zoology',
      classLevel: '12',
      unit: 'Unit 6: Reproduction',
      name: 'Reproductive Health',
      aliases: ['contraception', 'iud', 'mtp', 'sti', 'art', 'ivf', 'zift', 'gift', 'icsi', 'amniocentesis']
    },
    {
      id: 'BIO23',
      subject: 'Biology',
      branch: 'Botany',
      classLevel: '12',
      unit: 'Unit 7: Genetics and Evolution',
      name: 'Principles of Inheritance and Variation',
      aliases: ['mendel', 'genetics', 'linkage', 'recombination', 'pedigree', 'sex determination', 'down syndrome', 'haemophilia', 'thalassemia']
    },
    {
      id: 'BIO24',
      subject: 'Biology',
      branch: 'Botany',
      classLevel: '12',
      unit: 'Unit 7: Genetics and Evolution',
      name: 'Molecular Basis of Inheritance',
      aliases: ['dna replication', 'transcription', 'genetic code', 'translation', 'lac operon', 'hgp', 'dna fingerprinting', 'hershey chase']
    },
    {
      id: 'BIO25',
      subject: 'Biology',
      branch: 'Zoology',
      classLevel: '12',
      unit: 'Unit 7: Genetics and Evolution',
      name: 'Evolution',
      aliases: ['miller urey', 'darwin', 'natural selection', 'hardy weinberg', 'adaptive radiation', 'homologous', 'analogous', 'human evolution']
    },
    {
      id: 'BIO26',
      subject: 'Biology',
      branch: 'Zoology',
      classLevel: '12',
      unit: 'Unit 8: Biology and Human Welfare',
      name: 'Human Health and Disease',
      aliases: ['malaria', 'plasmodium', 'immunity', 'antibodies', 'aids', 'hiv', 'cancer', 'vaccines', 'drugs', 'opioids', 'cannabinoids']
    },
    {
      id: 'BIO27',
      subject: 'Biology',
      branch: 'Botany',
      classLevel: '12',
      unit: 'Unit 8: Biology and Human Welfare',
      name: 'Microbes in Human Welfare',
      aliases: ['sewage treatment', 'bod', 'biogas', 'methanogens', 'statins', 'cyclosporin', 'biocontrol', 'biofertilisers', 'mycorrhiza']
    },
    {
      id: 'BIO28',
      subject: 'Biology',
      branch: 'Zoology',
      classLevel: '12',
      unit: 'Unit 9: Biotechnology and its Applications',
      name: 'Biotechnology: Principles and Processes',
      aliases: ['biotech', 'restriction enzymes', 'pbr322', 'gel electrophoresis', 'pcr', 'bioreactor', 'rdna', 'cloning vector']
    },
    {
      id: 'BIO29',
      subject: 'Biology',
      branch: 'Zoology',
      classLevel: '12',
      unit: 'Unit 9: Biotechnology and its Applications',
      name: 'Biotechnology and its Applications',
      aliases: ['bt cotton', 'rnai', 'meloidogyne', 'humulin', 'gene therapy', 'ada deficiency', 'elisa', 'transgenic', 'biopiracy']
    },
    {
      id: 'BIO30',
      subject: 'Biology',
      branch: 'Botany',
      classLevel: '12',
      unit: 'Unit 10: Ecology and Environment',
      name: 'Organisms and Populations',
      aliases: ['population growth', 'logistic', 'verhulst pearl', 'mutualism', 'commensalism', 'parasitism', 'competition', 'predation']
    },
    {
      id: 'BIO31',
      subject: 'Biology',
      branch: 'Botany',
      classLevel: '12',
      unit: 'Unit 10: Ecology and Environment',
      name: 'Ecosystem',
      aliases: ['productivity', 'gpp', 'npp', 'decomposition', 'humification', 'energy flow', 'ecological pyramids', 'food chain']
    },
    {
      id: 'BIO32',
      subject: 'Biology',
      branch: 'Botany',
      classLevel: '12',
      unit: 'Unit 10: Ecology and Environment',
      name: 'Biodiversity and Conservation',
      aliases: ['species area', 'humboldt', 'evil quartet', 'in situ', 'ex situ', 'hotspots', 'sacred groves', 'red data', 'ramsar']
    }
  ];

  // Build immutable deep-frozen catalog & fast O(1) lookup maps
  const CHAPTER_LIST = [];
  const CHAPTER_BY_ID = Object.create(null);
  const CHAPTER_BY_NORM_NAME = Object.create(null);
  const CHAPTERS_BY_SUBJECT = {
    Physics: [],
    Chemistry: [],
    Biology: []
  };

  function normalizeText(str) {
    return String(str || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }

  RAW_CHAPTERS.forEach(function (item, index) {
    const searchBlob = normalizeText(
      item.id + ' ' +
      item.subject + ' ' +
      item.branch + ' ' +
      'class ' + item.classLevel + ' ' +
      item.unit + ' ' +
      item.name + ' ' +
      (item.aliases || []).join(' ')
    );

    const frozenItem = Object.freeze({
      order: index + 1,
      id: item.id,
      subject: item.subject,
      branch: item.branch,
      classLevel: item.classLevel,
      unit: item.unit,
      name: item.name,
      aliases: Object.freeze((item.aliases || []).slice()),
      searchBlob: searchBlob
    });

    CHAPTER_LIST.push(frozenItem);
    CHAPTER_BY_ID[frozenItem.id] = frozenItem;
    CHAPTER_BY_NORM_NAME[normalizeText(frozenItem.name)] = frozenItem;

    if (CHAPTERS_BY_SUBJECT[frozenItem.subject]) {
      CHAPTERS_BY_SUBJECT[frozenItem.subject].push(frozenItem);
    }
  });

  Object.freeze(CHAPTER_LIST);
  Object.freeze(CHAPTERS_BY_SUBJECT.Physics);
  Object.freeze(CHAPTERS_BY_SUBJECT.Chemistry);
  Object.freeze(CHAPTERS_BY_SUBJECT.Biology);

  // --------------------------------------------------------------------------
  // PUBLIC LOOKUP & SEARCH HELPERS
  // --------------------------------------------------------------------------
  function getAllChapters() {
    return CHAPTER_LIST;
  }

  function getSubjects() {
    return SUBJECT_ORDER;
  }

  function getSubjectMeta(subject) {
    return SUBJECT_META[String(subject || '').trim()] || null;
  }

  function getChapterById(chapterId) {
    const key = String(chapterId || '').trim().toUpperCase();
    return CHAPTER_BY_ID[key] || null;
  }

  function isValidChapterId(chapterId) {
    return Boolean(getChapterById(chapterId));
  }

  function getChaptersBySubject(subject) {
    const list = CHAPTERS_BY_SUBJECT[String(subject || '').trim()];
    return list ? list : [];
  }

  function resolveChapterByNameOrId(input) {
    const raw = String(input || '').trim();
    if (!raw) return null;
    const byId = getChapterById(raw);
    if (byId) return byId;
    return CHAPTER_BY_NORM_NAME[normalizeText(raw)] || null;
  }

  /**
   * Multi-token search used by Admin Searchable NEET 2027 Chapter Combobox
   * and Profile Chapter Tree search bar.
   */
  function searchChapters(query, subjectFilter) {
    const subj = String(subjectFilter || '').trim();
    const pool = (subj && CHAPTERS_BY_SUBJECT[subj]) ? CHAPTERS_BY_SUBJECT[subj] : CHAPTER_LIST;

    const normQ = normalizeText(query);
    if (!normQ) {
      return pool.slice();
    }

    const tokens = normQ.split(' ').filter(Boolean);
    const matches = [];

    for (let i = 0; i < pool.length; i++) {
      const ch = pool[i];
      let ok = true;
      for (let t = 0; t < tokens.length; t++) {
        if (ch.searchBlob.indexOf(tokens[t]) === -1) {
          ok = false;
          break;
        }
      }
      if (ok) matches.push(ch);
    }

    return matches;
  }

  function formatChapterLabel(chapterOrId) {
    const ch = (typeof chapterOrId === 'string') ? getChapterById(chapterOrId) : chapterOrId;
    if (!ch) return 'Unassigned Chapter';
    return ch.subject + ' • ' + ch.name + ' (Class ' + ch.classLevel + ')';
  }

  function formatChapterShort(chapterOrId) {
    const ch = (typeof chapterOrId === 'string') ? getChapterById(chapterOrId) : chapterOrId;
    if (!ch) return '--';
    return '[' + ch.id + '] ' + ch.name;
  }

  function getTotalChapterCount() {
    return CHAPTER_LIST.length;
  }

  global.NEET_SYLLABUS = Object.freeze({
    SUBJECTS: SUBJECT_ORDER,
    SUBJECT_META: SUBJECT_META,
    CHAPTERS: CHAPTER_LIST,
    getAllChapters: getAllChapters,
    getSubjects: getSubjects,
    getSubjectMeta: getSubjectMeta,
    getChapterById: getChapterById,
    isValidChapterId: isValidChapterId,
    getChaptersBySubject: getChaptersBySubject,
    resolveChapterByNameOrId: resolveChapterByNameOrId,
    searchChapters: searchChapters,
    formatChapterLabel: formatChapterLabel,
    formatChapterShort: formatChapterShort,
    getTotalChapterCount: getTotalChapterCount
  });
})(window);