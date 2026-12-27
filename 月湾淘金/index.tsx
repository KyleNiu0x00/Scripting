import { Navigation, Script } from 'scripting'
import MoonBay from './MoonBay'

async function main() {
  try {
    await Navigation.present({
      element: <MoonBay />,
      modalPresentationStyle: 'fullScreen',
      modalTransitionStyle: 'crossDissolve',
    })
  } finally {
    Script.exit()
  }
}

main()
