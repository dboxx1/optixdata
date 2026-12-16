// ScaffoldData's scaffold hire calculator settings (copied from its build.mjs)
export default {
  jobs:[
    ['front', 'Front or rear elevation', 1, 'One side of the house'],
    ['two', 'Front and rear', 2, 'Two long sides'],
    ['three', 'Three sides', 3, 'Front, rear and one gable'],
    ['wrap', 'Full wrap', 4, 'All four sides'],
    ['gable', 'Gable end only', 0, 'The short side of the house'],
    ['chimney', 'Chimney only', -1, 'A small scaffold to reach the chimney'],
    ['bridge', 'Conservatory bridge', -1, 'Spans a conservatory or extension roof'],
  ],
  fixed:{chimney:[450, 900], bridge:[400, 900]},
  setup:[300, 650], rate:[5.5, 8.5], extBase:[85, 100], ext:[1.2, 3.6], extFixed:[75, 150], storey:2.7, top:1.5, inclWeeks:6,
  region:{London:1.07, 'Northern Ireland':0.98}, licence:140,
};
