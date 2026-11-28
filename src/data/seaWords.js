// The two opening seas have separate vocabulary lists, ordered by topic.
const SHALLOWS = `
apple banana orange pear grape lemon lime peach plum cherry
melon mango kiwi berry coconut papaya guava fig date pineapple
bread rice noodle pasta soup salad sandwich pizza cake cookie
milk juice water tea coffee cocoa sugar salt butter cheese
egg meat beef pork chicken turkey ham bacon sausage tofu
bean pea corn carrot potato onion tomato pepper cabbage lettuce
cat dog bird duck goose swan hen chick cow calf
horse pony sheep goat pig rabbit mouse rat deer fox
bear wolf lion tiger zebra giraffe monkey panda elephant camel
fish shark whale dolphin seal crab shrimp lobster oyster clam
ant bee fly moth beetle spider snail worm slug butterfly
head hair face eye ear nose mouth tooth tongue neck
arm hand finger thumb elbow wrist leg knee ankle foot
back chest belly shoulder skin bone heart brain blood breath
red blue green yellow black white gray brown pink purple
one two three four five six seven eight nine ten
day night morning noon evening today tomorrow yesterday week month
sun moon star sky cloud rain snow wind storm fog
sea lake river pond beach island coast shore sand rock
home house room door wall floor roof window stairs kitchen
bed chair table desk sofa lamp clock mirror shelf drawer
book page pen pencil paper bag box bottle cup plate
shirt coat hat sock shoe dress skirt pants belt pocket
go come see look hear say read write walk run
keep doctor away eat drink sleep wake sit stand jump
`;

const CORAL = `
anchor sail mast hull deck rudder bow stern keel ferry
canoe kayak raft yacht vessel fleet harbor marina pier dock
compass chart route bearing distance latitude longitude heading waypoint beacon
tide current swell wave surge foam spray ripple eddy whirlpool
reef coral lagoon atoll estuary delta inlet bay strait channel
basin trench plateau slope ridge summit cliff cavern pebble boulder
shell sandbar seabed seafloor ocean offshore inland upstream downstream seaward
sunlight sunrise sunset daylight twilight darkness shadow rainbow thunder lightning
breeze gale gust drizzle shower downpour hail frost mist dew
trout salmon tuna cod herring mackerel sardine anchovy perch carp
eel ray skate marlin swordfish halibut flounder sturgeon minnow snapper
seahorse jellyfish starfish octopus squid cuttlefish nautilus urchin barnacle limpet
kelp seaweed algae sponge plankton mangrove seagrass anemone marsh wetland
pelican puffin tern heron kingfisher egret gull cormorant albatross penguin
porpoise orca walrus manatee dugong otter narwhal beluga terrapin turtle
scale gill fin spine jaw claw fang beak feather flipper
skeleton muscle whisker tentacle tusk horn hoof antenna eyeball nostril
predator prey hunter forager hatchling nest burrow colony flock school
spawn hatch migrate drift glide dive surface float sink paddle
row steer navigate moor cast reel hook bait tackle lure
net trap bucket basket crate barrel rope knot chain winch
build carve measure gather collect protect repair rescue explore discover
captain sailor pilot shipwright navigator keeper guide merchant diver fisher
voyage journey expedition return departure arrival passage crossing port destination
observation specimen habitat ecosystem species population conservation erosion sediment salinity
`;

export const SEA_WORDS = Object.freeze({
  shallow_cove: Object.freeze(SHALLOWS.trim().split(/\s+/)),
  coral_reef: Object.freeze(CORAL.trim().split(/\s+/)),
});
